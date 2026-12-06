from datetime import date
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, Field, HttpUrl, field_validator


class JewelleryPreset(BaseModel):
    kind: Literal["making", "exchange", "buyback"]
    percent: Decimal = Field(ge=0, le=100)
    as_of: date
    source_url: HttpUrl

    @field_validator("source_url")
    @classmethod
    def official_source(cls, url: HttpUrl) -> HttpUrl:
        if (
            url.scheme != "https"
            or url.host not in {"www.bajus.org", "bajus.org"}
            or url.username
            or url.password
        ):
            raise ValueError("Provide the official BAJUS source for the rate")
        return url
