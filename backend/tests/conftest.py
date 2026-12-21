from __future__ import annotations

import os
import tempfile
from pathlib import Path

import pytest

TEST_DIR = Path(tempfile.mkdtemp(prefix="vegetablekart-tests-"))
os.environ["ENVIRONMENT"] = "test"
os.environ["DATABASE_URL"] = f"sqlite:///{(TEST_DIR / 'test.db').as_posix()}"
os.environ["SECRET_KEY"] = "test-secret-key-vegetable-kart-0123456789"
os.environ["AUTO_SEED"] = "true"
os.environ["ALLOW_MOCK_PAYMENTS"] = "true"
os.environ["RAZORPAY_KEY_ID"] = ""
os.environ["RAZORPAY_KEY_SECRET"] = ""
os.environ["RATE_LIMIT_PER_MINUTE"] = "10000"

from fastapi.testclient import TestClient  # noqa: E402

from app.core.rate_limit import limiter  # noqa: E402
from app.main import app  # noqa: E402

DEMO_EMAIL = "demo@vegetablekart.in"
DEMO_PASSWORD = "Demo@12345"
ADMIN_EMAIL = "admin@vegetablekart.in"
ADMIN_PASSWORD = "Admin@12345"
RIDER_EMAIL = "rider@vegetablekart.in"
RIDER_PASSWORD = "Rider@12345"


@pytest.fixture()
def client():
    limiter._hits.clear()
    with TestClient(app) as test_client:
        yield test_client


def login(client: TestClient, email: str, password: str) -> dict:
    response = client.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert response.status_code == 200, response.text
    return response.json()


def login_demo(client: TestClient) -> dict:
    return login(client, DEMO_EMAIL, DEMO_PASSWORD)


def login_admin(client: TestClient) -> dict:
    return login(client, ADMIN_EMAIL, ADMIN_PASSWORD)


def login_rider(client: TestClient) -> dict:
    return login(client, RIDER_EMAIL, RIDER_PASSWORD)


def logout(client: TestClient) -> None:
    client.post("/api/v1/auth/logout")


def first_product(client: TestClient) -> dict:
    response = client.get("/api/v1/products")
    assert response.status_code == 200
    return response.json()["items"][0]


def demo_address(client: TestClient) -> dict:
    response = client.get("/api/v1/auth/addresses")
    assert response.status_code == 200
    return response.json()[0]


def add_to_cart(client: TestClient, product_id: str, quantity: int = 1) -> dict:
    response = client.post(
        "/api/v1/cart/items", json={"product_id": product_id, "quantity": quantity}
    )
    assert response.status_code == 200, response.text
    return response.json()


def clear_cart(client: TestClient) -> None:
    client.delete("/api/v1/cart")
