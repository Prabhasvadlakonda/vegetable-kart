from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

from app.core.security import MAX_PASSWORD_BYTES, sanitize_text


class RegisterIn(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    phone: str | None = Field(default=None, max_length=20)
    password: str = Field(min_length=8, max_length=72)

    @field_validator("name")
    @classmethod
    def clean_name(cls, value: str) -> str:
        return sanitize_text(value, max_length=120)

    @field_validator("phone")
    @classmethod
    def clean_phone(cls, value: str | None) -> str | None:
        if not value:
            return None
        digits = "".join(ch for ch in value if ch.isdigit() or ch == "+")
        if len(digits) < 10:
            raise ValueError("Enter a valid phone number")
        return digits[:20]

    @field_validator("password")
    @classmethod
    def strong_password(cls, value: str) -> str:
        if len(value.encode("utf-8")) > MAX_PASSWORD_BYTES:
            raise ValueError("Password is too long")
        if not any(c.isalpha() for c in value) or not any(c.isdigit() for c in value):
            raise ValueError("Password must contain at least one letter and one number")
        return value


class LoginIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=72)


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    email: str
    phone: str | None = None
    role: str
    is_active: bool
    created_at: datetime


class AuthOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_at: int
    user: UserOut


class ProfileUpdateIn(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=120)
    phone: str | None = Field(default=None, max_length=20)

    @field_validator("name")
    @classmethod
    def clean_name(cls, value: str | None) -> str | None:
        return sanitize_text(value, max_length=120) if value else value


class AddressIn(BaseModel):
    label: str = Field(default="Home", max_length=40)
    recipient_name: str = Field(min_length=2, max_length=120)
    phone: str = Field(min_length=10, max_length=20)
    line1: str = Field(min_length=5, max_length=255)
    line2: str | None = Field(default=None, max_length=255)
    landmark: str | None = Field(default=None, max_length=160)
    city: str = Field(default="Hyderabad", max_length=80)
    state: str = Field(default="Telangana", max_length=80)
    pincode: str = Field(min_length=6, max_length=10)
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)
    is_default: bool = False

    @field_validator("label", "recipient_name", "line1", "line2", "landmark", "city", "state")
    @classmethod
    def clean_text(cls, value: str | None) -> str | None:
        return sanitize_text(value) if value else value

    @field_validator("phone")
    @classmethod
    def clean_phone(cls, value: str) -> str:
        digits = "".join(ch for ch in value if ch.isdigit() or ch == "+")
        if len(digits) < 10:
            raise ValueError("Enter a valid phone number")
        return digits

    @field_validator("pincode")
    @classmethod
    def clean_pincode(cls, value: str) -> str:
        digits = "".join(ch for ch in value if ch.isdigit())
        if len(digits) != 6:
            raise ValueError("Pincode must be 6 digits")
        return digits


class AddressUpdateIn(AddressIn):
    pass


class AddressOut(AddressIn):
    model_config = ConfigDict(from_attributes=True)

    id: str
    user_id: str
    created_at: datetime


class DeliveryPartnerProfileOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    vehicle_type: str
    vehicle_number: str | None
    license_number: str | None
    is_available: bool
    is_verified: bool
    rating: float
    total_deliveries: int
    earnings_paise: int


class MeOut(UserOut):
    addresses: list[AddressOut] = []
    delivery_profile: DeliveryPartnerProfileOut | None = None
