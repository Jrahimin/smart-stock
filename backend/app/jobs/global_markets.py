"""Scheduler entry point and operations CLI for the independent market feeds."""

import argparse
import asyncio
import csv
from datetime import UTC, date, datetime
from decimal import Decimal, InvalidOperation
from pathlib import Path
from urllib.parse import urlsplit

import httpx
from apscheduler.schedulers.asyncio import AsyncIOScheduler

from sqlalchemy.dialects.postgresql import insert

from app.core.database_session import AsyncSessionLocal
from app.models import GlobalPrice
from app.modules.global_markets.catalog import BHORI_GRAMS, CATALOG, PURITIES
from app.modules.global_markets.repository import MarketRepository
from app.modules.global_markets.schemas import Observation
from app.modules.global_markets.ingestion import (
    backfill,
    backfill_metal_reference,
    import_notice,
    scheduled_history,
    scheduled_sync,
    sync_quotes,
    sync_local_metal,
)
from app.modules.global_markets.providers import DHAKA, BajusNotice

_scheduler: AsyncIOScheduler | None = None


def read_historical_gold_csv(path: Path) -> list[Observation]:
    observations = []
    seen = set()
    with path.open(encoding="utf-8-sig", newline="") as stream:
        for line, row in enumerate(csv.DictReader(stream), start=2):
            try:
                older = "date_as_published" in row
                if older:
                    day = date.fromisoformat(row["date_as_published"])
                else:
                    # The supplied archive does not establish exact times for same-day changes.
                    label = row["date_label_as_published"]
                    if "(" in label:
                        continue
                    day = datetime.strptime(label, "%d %B %Y").date()
                if day >= datetime.now(DHAKA).date():
                    continue
                if day in seen:
                    raise ValueError("Duplicate date")
                seen.add(day)
                url = row["source_url"]
                parsed = urlsplit(url)
                expected_hosts = {"www.alaminjewellers.com", "bangladeshbusinessdir.com"} if older else {"bajus.info"}
                if parsed.scheme != "https" or parsed.hostname not in expected_hosts:
                    raise ValueError("Unexpected source URL")
                stamp = datetime.combine(day, datetime.min.time(), DHAKA)
                for purity in PURITIES:
                    value = row[f"{purity}_bdt_per_{'gram' if older else 'bhori'}"]
                    if older and not value.strip():
                        continue
                    amount = Decimal(value)
                    if not amount.is_finite() or amount <= 0:
                        raise ValueError("Invalid rate")
                    observations.append(Observation(
                        asset=f"bajus-{purity}", kind="daily", period_at=stamp,
                        source_at=stamp, price=(amount if older else amount / BHORI_GRAMS).quantize(Decimal("0.00000001")),
                        provider=parsed.hostname, source_url=url, quality="reference", vat="unspecified",
                    ))
            except (KeyError, ValueError, InvalidOperation) as exc:
                raise ValueError(f"CSV row {line}: {exc}") from exc
    if not observations:
        raise ValueError("No unambiguous historical prices")
    return observations


async def import_historical_gold(rows: list[Observation]) -> None:
    async with AsyncSessionLocal.begin() as session:
        await MarketRepository(session).register([CATALOG[f"bajus-{p}"] for p in PURITIES])
        stmt = insert(GlobalPrice).values([row.model_dump() for row in rows])
        await session.execute(stmt.on_conflict_do_nothing(index_elements=["asset", "kind", "period_at"]))


def start_global_markets_scheduler() -> None:
    global _scheduler
    if _scheduler and _scheduler.running:
        return
    _scheduler = AsyncIOScheduler(timezone=UTC)
    _scheduler.add_job(
        scheduled_sync,
        "interval",
        minutes=5,
        id="global-markets",
        coalesce=True,
        max_instances=1,
        next_run_time=datetime.now(UTC),
    )
    _scheduler.add_job(
        scheduled_history,
        "interval",
        seconds=910,
        id="global-markets-history",
        coalesce=True,
        max_instances=1,
        next_run_time=datetime.now(UTC),
    )
    _scheduler.start()


def stop_global_markets_scheduler() -> None:
    global _scheduler
    if _scheduler and _scheduler.running:
        _scheduler.shutdown(wait=False)
    _scheduler = None


def read_notice_csv(path: Path) -> list[BajusNotice]:
    notices = []
    seen = set()
    with path.open(encoding="utf-8-sig", newline="") as stream:
        reader = csv.DictReader(stream)
        for row in reader:
            try:
                rates = {p: row.pop(p) for p in ("22k", "21k", "18k", "traditional")}
                notice = BajusNotice.model_validate({**row, "rates": rates})
                stamp = notice.observations(datetime.now(UTC))[0].period_at
                identity = (notice.metal, stamp)
                if identity in seen:
                    raise ValueError("Duplicate metal and effective time")
                seen.add(identity)
                notices.append(notice)
            except (KeyError, ValueError) as exc:
                raise ValueError(f"CSV row {reader.line_num}: {exc}") from exc
    if not notices:
        raise ValueError("No notices in the CSV file")
    return notices


async def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("sync")
    history = commands.add_parser("backfill")
    history.add_argument("asset", choices=CATALOG)
    history.add_argument("--from", dest="start", required=True, type=date.fromisoformat)
    history.add_argument("--to", dest="end", required=True, type=date.fromisoformat)
    history.add_argument(
        "--wait", action="store_true", help="Continue metal/crypto backfill across quota windows"
    )
    reference = commands.add_parser("backfill-reference")
    reference.add_argument("asset", choices=("gold", "silver"))
    reference.add_argument("--from", dest="start", required=True, type=date.fromisoformat)
    reference.add_argument("--to", dest="end", required=True, type=date.fromisoformat)
    notice = commands.add_parser("import-bajus")
    notice.add_argument("file", type=Path)
    batch = commands.add_parser("import-bajus-csv")
    batch.add_argument("file", type=Path)
    historical = commands.add_parser("import-gold-history-csv")
    historical.add_argument("file", type=Path)
    args = parser.parse_args()
    if args.command == "import-gold-history-csv":
        rows = read_historical_gold_csv(args.file)
        await import_historical_gold(rows)
        print(f"Processed {len(rows)} historical rates")
        return
    if args.command == "import-bajus-csv":
        for item in read_notice_csv(args.file):
            print(f"Stored {await import_notice(item)} {item.metal} rates for {item.effective}")
        return
    async with httpx.AsyncClient(timeout=10) as client:
        if args.command == "sync":
            results = await sync_quotes(client)
            for metal in ("gold", "silver"):
                local = await sync_local_metal(client, metal)
                if local not in {"disabled", "not due"}:
                    results[f"Bangladesh {metal}"] = local
            print(results or "No feeds due")
            if any(not v.startswith("stored ") for v in results.values()):
                raise SystemExit(1)
        elif args.command == "backfill":
            asset = CATALOG[args.asset]
            while True:
                result = await backfill(client, asset, args.start, args.end)
                print(result, flush=True)
                if (
                    not args.wait
                    or asset.category == "fx"
                    or result in {"complete", "unavailable dates deferred"}
                ):
                    break
                await asyncio.sleep(900)
        elif args.command == "backfill-reference":
            print(await backfill_metal_reference(client, CATALOG[args.asset], args.start, args.end))
        else:
            verified = BajusNotice.model_validate_json(args.file.read_text(encoding="utf-8-sig"))
            print(f"Stored {await import_notice(verified)} effective rates")


if __name__ == "__main__":
    asyncio.run(main())
