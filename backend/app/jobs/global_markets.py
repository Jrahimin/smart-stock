"""Scheduler entry point and operations CLI for the independent market feeds."""

import argparse
import asyncio
from datetime import UTC, date, datetime
from pathlib import Path

import httpx
from apscheduler.schedulers.asyncio import AsyncIOScheduler

from app.modules.global_markets.catalog import CATALOG
from app.modules.global_markets.ingestion import (
    backfill,
    backfill_metal_reference,
    import_notice,
    scheduled_history,
    scheduled_sync,
    sync_quotes,
    verify_bajus,
)
from app.modules.global_markets.providers import BajusNotice

_scheduler: AsyncIOScheduler | None = None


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
        minutes=15,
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
    args = parser.parse_args()
    async with httpx.AsyncClient(timeout=10) as client:
        if args.command == "sync":
            results = await sync_quotes(client)
            local = await verify_bajus(client)
            if local not in {"disabled", "not due", "verified"}:
                results["BAJUS"] = local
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
