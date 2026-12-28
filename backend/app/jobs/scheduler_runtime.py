import logging

from app.core.core_config import get_settings
from app.jobs.email_campaign_scheduler import (
    start_email_campaign_scheduler,
    stop_email_campaign_scheduler,
)
from app.jobs.global_markets import start_global_markets_scheduler, stop_global_markets_scheduler
from app.jobs.market_data_scheduler import (
    daily_market_sync_scheduler,
    market_snapshot_scheduler,
    stock_details_sync_scheduler,
)
from app.jobs.money_email_scheduler import start_money_email_scheduler, stop_money_email_scheduler
from app.jobs.portfolio_summary_scheduler import (
    start_portfolio_summary_scheduler,
    stop_portfolio_summary_scheduler,
)
from app.jobs.pulse_cache_scheduler import start_pulse_cache_scheduler, stop_pulse_cache_scheduler
from app.jobs.system_job_queue import system_job_queue_runtime

logger = logging.getLogger(__name__)


async def start_application_schedulers() -> None:
    settings = get_settings()
    await system_job_queue_runtime.start()
    if settings.global_markets_sync_enabled:
        start_global_markets_scheduler()

    if settings.market_snapshot_scheduler_enabled:
        market_snapshot_scheduler.start()
        logger.info("Market snapshot scheduler started")
        start_pulse_cache_scheduler()
        logger.info("Pulse cache scheduler started")
    else:
        logger.info("Market snapshot scheduler disabled by configuration")

    if settings.daily_market_sync_scheduler_enabled:
        daily_market_sync_scheduler.start()
        logger.info("Daily market sync scheduler started")
    else:
        logger.info("Daily market sync scheduler disabled by configuration")

    if settings.stock_details_sync_scheduler_enabled:
        stock_details_sync_scheduler.start()
        logger.info("Stock details sync scheduler started")
    else:
        logger.info("Stock details sync scheduler disabled by configuration")

    start_email_campaign_scheduler()
    logger.info("Email campaign scheduler started")

    if settings.portfolio_summary_email_scheduler_enabled:
        start_portfolio_summary_scheduler()
        logger.info("Portfolio summary email scheduler started")
    else:
        logger.info("Portfolio summary email scheduler disabled by configuration")

    if settings.money_email_scheduler_enabled:
        start_money_email_scheduler()
        logger.info("My Money email scheduler started")


async def stop_application_schedulers() -> None:
    stop_global_markets_scheduler()
    stop_money_email_scheduler()
    stop_pulse_cache_scheduler()
    logger.info("Stopping portfolio summary email scheduler")
    stop_portfolio_summary_scheduler()

    logger.info("Stopping email campaign scheduler")
    stop_email_campaign_scheduler()

    logger.info("Stopping market snapshot scheduler")
    await market_snapshot_scheduler.stop()

    logger.info("Stopping daily market sync scheduler")
    await daily_market_sync_scheduler.stop()

    logger.info("Stopping stock details sync scheduler")
    await stock_details_sync_scheduler.stop()

    logger.info("Stopping system job queue worker")
    await system_job_queue_runtime.stop()
