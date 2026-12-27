from uuid import UUID

import jwt

from app.core.core_config import get_settings

_PURPOSE = "money-emails-stop"


def create_stop_token(user_id: UUID) -> str:
    settings = get_settings()
    payload = {"sub": str(user_id), "type": _PURPOSE}
    return jwt.encode(payload, settings.jwt_secret_key, algorithm=settings.jwt_algorithm)


def read_stop_token(token: str) -> UUID | None:
    settings = get_settings()
    try:
        payload = jwt.decode(token, settings.jwt_secret_key, algorithms=[settings.jwt_algorithm])
        return UUID(payload["sub"]) if payload.get("type") == _PURPOSE else None
    except (jwt.InvalidTokenError, KeyError, ValueError):
        return None
