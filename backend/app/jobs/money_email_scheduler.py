import logging

from apscheduler.schedulers.asyncio import AsyncIOScheduler
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.core_config import Settings, get_settings
from app.core.database_session import AsyncSessionLocal
from app.modules.mail.mail_service import MailService
from app.modules.mail.portfolio_summary_email_language import parse_app_locale
from app.modules.wealth.money.money_email_token import create_stop_token
from app.modules.wealth.money.money_emails import compose, messages_for
from app.modules.wealth.money.money_service import MoneyService, build_money_service

logger = logging.getLogger(__name__)

money_email_scheduler = AsyncIOScheduler(timezone="Asia/Dhaka")


async def deliver_money_emails(
    *, service: MoneyService, mail: MailService, session: AsyncSession, settings: Settings
) -> int:
    """Each message is marked before it is sent, so a second run or a second worker skips it."""
    repository, sent = service.repository, 0
    page = f"{settings.frontend_base_url.rstrip('/')}/wealth/snapshot"
    # Plain values: a rollback for one reader must not touch the others.
    readers = [
        (user.id, user.email, user.display_name, parse_app_locale(user.preferred_locale))
        for user in await repository.email_readers()
    ]
    for user_id, email, name, locale in readers:
        try:
            for message in messages_for(await service.account(user_id), locale):
                claimed = await repository.claim_email(user_id, message.key)
                await session.commit()
                if not claimed:
                    continue
                # After "#", so the token never reaches a server log.
                stop_url = f"{page}#stop={create_stop_token(user_id)}"
                text, html = compose(message, name=name, url=page, stop_url=stop_url, locale=locale)
                try:
                    await mail.send_email(
                        to_email=email, subject=message.subject, body=text, body_html=html
                    )
                    sent += 1
                except Exception:
                    await repository.release_email(user_id, message.key)
                    await session.commit()
                    raise
        except Exception:
            await session.rollback()
            logger.exception("Failed to send My Money email for user %s", user_id)
    return sent


async def _run() -> None:
    settings = get_settings()
    async with AsyncSessionLocal() as session:
        await deliver_money_emails(
            service=build_money_service(session),
            mail=MailService(settings),
            session=session,
            settings=settings,
        )


def start_money_email_scheduler() -> None:
    if money_email_scheduler.running:
        return
    money_email_scheduler.add_job(
        _run,
        trigger="cron",
        hour=9,
        id="money-emails",
        replace_existing=True,
        max_instances=1,
        coalesce=True,
    )
    money_email_scheduler.start()


def stop_money_email_scheduler() -> None:
    if money_email_scheduler.running:
        money_email_scheduler.shutdown(wait=False)
