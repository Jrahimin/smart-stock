"""Keeps the anonymous Market Pulse answer ready between snapshot rebuilds.

Snapshots prepare it during the session. Outside it, a new day, a market status
change or an expired entry leaves nothing cached, so this fills the gap.
"""

from apscheduler.schedulers.asyncio import AsyncIOScheduler

from app.core.core_config import get_settings
from app.core.enums import ExchangeCode
from app.core.redis_client import get_redis_client
from app.jobs.market_cache_rebuild import warm_pulse_cache

pulse_cache_scheduler = AsyncIOScheduler(timezone="Asia/Dhaka")


async def ensure_pulse_cache() -> None:
    await warm_pulse_cache(ExchangeCode.DSE, settings=get_settings(), redis=get_redis_client(), replace=False)


def start_pulse_cache_scheduler() -> None:
    if pulse_cache_scheduler.running:
        return
    pulse_cache_scheduler.add_job(
        ensure_pulse_cache,
        trigger="cron",
        # Offset from the quarter-hour snapshots, which prepare Pulse themselves.
        minute="3-59/5",
        id="pulse-cache",
        replace_existing=True,
        max_instances=1,
        coalesce=True,
        misfire_grace_time=60,
    )
    pulse_cache_scheduler.start()


def stop_pulse_cache_scheduler() -> None:
    if pulse_cache_scheduler.running:
        pulse_cache_scheduler.shutdown(wait=False)
