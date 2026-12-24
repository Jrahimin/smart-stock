"""Needs an explicit disposable PostgreSQL database; see test_tax_planner_v2_persistence."""

import asyncio
import os
from collections.abc import AsyncIterator
from datetime import date
from importlib.util import module_from_spec, spec_from_file_location
from pathlib import Path
from uuid import UUID

import pytest
from alembic.migration import MigrationContext
from alembic.operations import Operations
from fastapi import FastAPI
from httpx import ASGITransport, AsyncClient
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError

from app.api.v1.v1_router import router as v1_router
from app.core.database_session import get_db_session
from app.core.enums import UserRole
from app.core.exception_handlers import register_exception_handlers
from app.core.security_config import ANONYMOUS_USER_CONTEXT, UserContext
from app.modules.wealth.sanchayapatra import router as sanchayapatra_router
from app.tests.test_tax_planner_v2_persistence import _DSN, isolated_postgres

_ACTOR = UUID("f9b78086-e81b-44f7-b3a7-8102e88cf125")
_MIGRATION = (
    Path(__file__).resolve().parents[2]
    / "alembic" / "versions" / "g1t2u3v4w5x6_add_sanchayapatra_rates.py"
)
_ADMIN = "/admin/sanchayapatra"
_PUBLIC = "/wealth/sanchayapatra"
EDITOR = {"x-test-role": UserRole.SUPER_ADMIN.value}
READER = {"x-test-role": UserRole.ADMIN.value}


def _migration():
    spec = spec_from_file_location("isolated_sanchayapatra_migration", _MIGRATION)
    module = module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


@pytest.fixture
async def database():
    dsn = os.getenv(_DSN)
    if not dsn:
        pytest.skip(f"Set {_DSN} to run isolated PostgreSQL integration tests")
    async with isolated_postgres(dsn) as (engine, sessions):
        def upgrade(connection) -> None:
            with Operations.context(MigrationContext.configure(connection)):
                _migration().upgrade()

        async with engine.begin() as connection:
            await connection.run_sync(upgrade)
        yield engine, sessions


@pytest.fixture
async def site(database, monkeypatch):
    _, sessions = database
    app = FastAPI()
    app.include_router(v1_router)
    register_exception_handlers(app)

    @app.middleware("http")
    async def identity(request, call_next):
        role = request.headers.get("x-test-role")
        request.state.user = (
            UserContext(user_id=str(_ACTOR), display_name="Test", is_authenticated=True, roles=[role])
            if role
            else ANONYMOUS_USER_CONTEXT
        )
        return await call_next(request)

    async def scoped() -> AsyncIterator:
        async with sessions() as session:
            yield session

    app.dependency_overrides[get_db_session] = scoped
    clock = {"today": date(2026, 12, 24)}
    monkeypatch.setattr(sanchayapatra_router, "dhaka_today", lambda: clock["today"])
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        yield client, clock


async def _draft(client, **body):
    response = await client.post(f"{_ADMIN}/drafts", json=body or {"mode": "next"}, headers=EDITOR)
    assert response.status_code == 200, response.text
    return response.json()["data"]


async def _save(client, draft, rules):
    return await client.put(
        f"{_ADMIN}/drafts/{draft['id']}",
        json={"edit_version": draft["edit_version"], "rules": rules},
        headers=EDITOR,
    )


async def _publish(client, draft, **changes):
    return await client.post(
        f"{_ADMIN}/drafts/{draft['id']}/publish",
        json={
            "edit_version": draft["edit_version"],
            "content_hash": draft["content_hash"],
            "reason": "Checked with the notice",
            "compared_with_notice": True,
            "acknowledge_warnings": True,
            **changes,
        },
        headers=EDITOR,
    )


async def _calculate(client, **body):
    return await client.post(
        f"{_PUBLIC}/calculate",
        json={"certificate_type": "family-savings", "principal": 500000, **body},
    )


async def test_nothing_is_shown_until_rates_are_published(site) -> None:
    client, clock = site
    empty = (await client.get(f"{_PUBLIC}/rates")).json()["data"]
    assert (empty["state"], empty["certificates"]) == ("missing", [])
    assert (await _calculate(client)).status_code == 503

    draft = await _draft(client)
    assert (await client.get(f"{_PUBLIC}/rates")).json()["data"]["state"] == "missing"
    refused = await _publish(client, draft, acknowledge_warnings=False)
    assert refused.json()["error_code"] == "SANCHAYAPATRA_WARNINGS", refused.text
    assert (await _publish(client, draft, compared_with_notice=False)).status_code == 422
    assert (await _publish(client, draft, reason=" ")).status_code == 422
    assert (await _publish(client, draft)).status_code == 200

    rates = (await client.get(f"{_PUBLIC}/rates")).json()["data"]
    assert rates["state"] == "current"
    assert float(rates["certificates"][0]["example"]["payout"]) == 4473.75
    result = (await _calculate(client)).json()["data"]
    assert (result["rate_state"], float(result["payout"])) == ("current", 4473.75)
    assert result["revision_id"] == draft["id"]

    clock["today"] = date(2027, 1, 1)
    assert (await _calculate(client)).json()["data"]["rate_state"] == "expired"
    clock["today"] = date(2027, 3, 2)
    assert (await client.get(f"{_PUBLIC}/rates")).json()["data"]["state"] == "outdated"
    assert (await _calculate(client)).status_code == 503
    # Someone who bought while the rates were valid still gets an answer.
    assert (await _calculate(client, purchase_date="2026-08-10")).json()["data"]["rate_state"] == "past"


async def test_a_new_period_never_changes_an_older_purchase(site) -> None:
    client, clock = site
    assert (await _publish(client, await _draft(client))).status_code == 200

    new = await _draft(client, mode="next")
    assert (new["effective_from"], new["effective_to"]) == ("2027-01-01", "2027-06-30")
    assert new["rules"]["source"]["url"] == ""
    not_ready = await _publish(client, new)
    assert not_ready.json()["error_code"] == "SANCHAYAPATRA_NOT_READY"
    rules = new["rules"]
    rules["source"] = {
        "notice_number": "Test 1", "notice_date": "2026-12-24",
        "url": "https://nationalsavings.gov.bd/test", "checked_on": "2026-12-24",
    }
    rules["certificates"][0]["rates"] = [["9", "9.5", "10", "10.5", "11"], ["8", "8.5", "9", "9.5", "10"]]
    saved = (await _save(client, new, rules)).json()["data"]
    assert saved["edit_version"] == 2
    assert (await _save(client, new, rules)).status_code == 409
    assert (await _publish(client, saved)).status_code == 200

    # Published ahead of time, but not used before its first day.
    assert float((await _calculate(client)).json()["data"]["annual_rate"]) == 11.93
    clock["today"] = date(2027, 2, 1)
    assert float((await _calculate(client)).json()["data"]["annual_rate"]) == 11
    old = (await _calculate(client, purchase_date="2026-12-31")).json()["data"]
    assert (old["rate_state"], float(old["annual_rate"])) == ("past", 11.93)
    unknown = await _calculate(client, purchase_date="2025-06-30")
    assert unknown.json()["error_code"] == "SANCHAYAPATRA_RATE_UNKNOWN"
    assert (await _calculate(client, purchase_date="2027-02-02")).status_code == 422


async def test_corrections_replace_and_overlaps_are_refused(site, database) -> None:
    client, _ = site
    first = await _draft(client)
    assert (await _publish(client, first)).status_code == 200

    fix = await _draft(client, mode="correct", revision_id=first["id"])
    assert (await client.post(f"{_ADMIN}/drafts", json={"mode": "next"}, headers=EDITOR)).status_code == 409
    preview = (await client.get(f"{_ADMIN}/drafts/{fix['id']}/preview", headers=READER)).json()["data"]
    assert preview["blockers"] == []
    assert preview["rows"][0]["before"]["payout"] == preview["rows"][0]["after"]["payout"]
    assert (await _publish(client, fix)).status_code == 200
    overview = (await client.get(f"{_ADMIN}/revisions", headers=READER)).json()["data"]
    assert [row["status"] for row in overview["revisions"]] == ["published", "superseded"]
    assert (overview["active_revision_id"], overview["days_left"]) == (fix["id"], 7)

    clash = await _draft(client, mode="next")
    clash["rules"]["effective_from"] = "2026-12-01"
    saved = (await _save(client, clash, clash["rules"])).json()["data"]
    blocked = (await _publish(client, saved)).json()["details"]["issues"]
    assert "DATES_OVERLAP" in {issue["code"] for issue in blocked}

    # The database refuses it too, whatever the code does.
    engine, _ = database
    with pytest.raises(IntegrityError):
        async with engine.begin() as connection:
            await connection.execute(
                text(
                    "UPDATE sanchayapatra_rate_revisions SET status='published', published_at=now(), "
                    "published_by_user_id=:actor, change_reason='x' WHERE status='draft'"
                ),
                {"actor": _ACTOR},
            )

    gone = await client.post(
        f"{_ADMIN}/drafts/{saved['id']}/discard",
        json={"edit_version": saved["edit_version"], "content_hash": saved["content_hash"], "reason": "Test"},
        headers=EDITOR,
    )
    assert gone.json()["data"]["status"] == "discarded"


async def test_only_super_admins_can_change_rates(site) -> None:
    client, _ = site
    assert (await client.get(f"{_ADMIN}/revisions")).status_code == 401
    assert (await client.post(f"{_ADMIN}/drafts", json={"mode": "next"})).status_code == 401
    assert (await client.get(f"{_ADMIN}/revisions", headers=READER)).status_code == 200
    assert (await client.post(f"{_ADMIN}/drafts", json={"mode": "next"}, headers=READER)).status_code == 403
    draft = await _draft(client)
    denied = await client.post(f"{_ADMIN}/drafts/{draft['id']}/publish", json={}, headers=READER)
    assert denied.status_code == 403


async def test_two_admins_cannot_start_two_drafts(site) -> None:
    client, _ = site
    answers = await asyncio.gather(
        *(client.post(f"{_ADMIN}/drafts", json={"mode": "next"}, headers=EDITOR) for _ in range(3))
    )
    assert sorted(answer.status_code for answer in answers) == [200, 409, 409]
