from decimal import Decimal
from typing import Annotated
from uuid import UUID

from pydantic import Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exception_handlers import NotFoundError
from app.models import User

MAX_PORTFOLIO_CASH = Decimal("99999999999999.99")
PortfolioCashAmount = Annotated[Decimal, Field(ge=0, le=MAX_PORTFOLIO_CASH, decimal_places=2)]


async def lock_portfolio_cash_owner(session: AsyncSession, user_id: UUID) -> User:
    user = await session.scalar(select(User).where(User.id == user_id).with_for_update())
    if user is None:
        raise NotFoundError("User was not found")
    return user
