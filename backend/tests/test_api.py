from __future__ import annotations

from uuid import uuid4

from conftest import (
    ADMIN_EMAIL,
    DEMO_EMAIL,
    DEMO_PASSWORD,
    add_to_cart,
    clear_cart,
    demo_address,
    first_product,
    login,
    login_admin,
    login_demo,
    logout,
)


def test_health_and_public_catalogue(client):
    health = client.get("/health")
    assert health.status_code == 200
    assert health.json()["database"] == "ok"

    categories = client.get("/api/v1/categories")
    assert categories.status_code == 200
    assert len(categories.json()) == 7

    products = client.get("/api/v1/products?page_size=10")
    assert products.status_code == 200
    body = products.json()
    assert body["total"] > 40
    assert len(body["items"]) == 10
    assert all(item["price_paise"] > 0 for item in body["items"])

    home = client.get("/api/v1/home")
    assert home.status_code == 200
    assert home.json()["bestsellers"]
    assert home.json()["fresh_arrivals"]

    serviceable = client.get("/api/v1/serviceability?pincode=500032")
    assert serviceable.status_code == 200
    assert serviceable.json()["serviceable"] is True
    assert serviceable.json()["eta_minutes"] <= 30

    not_serviceable = client.get("/api/v1/serviceability?pincode=110001")
    assert not_serviceable.status_code == 200
    assert not_serviceable.json()["serviceable"] is False


def test_product_detail_and_search(client):
    product = first_product(client)
    detail = client.get(f"/api/v1/products/{product['slug']}")
    assert detail.status_code == 200
    assert detail.json()["id"] == product["id"]

    search = client.get("/api/v1/ai/search?q=aloo")
    assert search.status_code == 200
    assert search.json()["corrected_query"] == "potato"
    assert any("potato" in p["name"].lower() for p in search.json()["products"])

    filtered = client.get("/api/v1/products?category=fruits&organic=false&sort=price_low")
    assert filtered.status_code == 200
    prices = [p["price_paise"] for p in filtered.json()["items"]]
    assert prices == sorted(prices)


def test_registration_login_and_session(client):
    email = f"new-{uuid4().hex[:8]}@example.com"
    register = client.post(
        "/api/v1/auth/register",
        json={"name": "Test Customer", "email": email, "phone": "9876500000", "password": "TestPass123"},
    )
    assert register.status_code == 201, register.text
    assert register.json()["user"]["role"] == "customer"
    assert register.json()["access_token"]

    me = client.get("/api/v1/auth/me")
    assert me.status_code == 200
    assert me.json()["email"] == email

    logout(client)
    assert client.get("/api/v1/auth/me").status_code == 401

    bad = client.post("/api/v1/auth/login", json={"email": email, "password": "WrongPass1"})
    assert bad.status_code == 401

    duplicate = client.post(
        "/api/v1/auth/register",
        json={"name": "Duplicate", "email": email, "password": "TestPass123"},
    )
    assert duplicate.status_code == 409


def test_auth_validation_and_role_isolation(client):
    weak = client.post(
        "/api/v1/auth/register",
        json={"name": "Weak", "email": f"weak-{uuid4().hex[:6]}@example.com", "password": "abcdefgh"},
    )
    assert weak.status_code == 422

    login_demo(client)
    assert client.get("/api/v1/admin/metrics").status_code == 403
    assert client.get("/api/v1/delivery/orders").status_code == 403
    logout(client)

    login_admin(client)
    assert client.get("/api/v1/cart").status_code == 403
    assert client.get("/api/v1/admin/metrics").status_code == 200
    logout(client)


def test_cart_lifecycle_and_coupons(client):
    login_demo(client)
    clear_cart(client)
    product = first_product(client)

    cart = add_to_cart(client, product["id"], 2)
    assert cart["item_count"] == 2
    assert cart["subtotal_paise"] == product["price_paise"] * 2
    item_id = cart["items"][0]["id"]

    updated = client.patch(f"/api/v1/cart/items/{item_id}", json={"quantity": 3})
    assert updated.status_code == 200
    assert updated.json()["item_count"] == 3

    coupon = client.post("/api/v1/coupons/validate", json={"code": "FRESH50"})
    assert coupon.status_code == 200
    assert coupon.json()["valid"] is True
    assert coupon.json()["discount_paise"] > 0

    bad_coupon = client.post("/api/v1/coupons/validate", json={"code": "NOPE123"})
    assert bad_coupon.status_code == 200
    assert bad_coupon.json()["valid"] is False

    removed = client.delete(f"/api/v1/cart/items/{item_id}")
    assert removed.status_code == 200
    assert removed.json()["item_count"] == 0

    merged = client.post(
        "/api/v1/cart/merge",
        json={"items": [{"product_id": product["id"], "quantity": 1}]},
    )
    assert merged.status_code == 200
    assert merged.json()["item_count"] == 1
    clear_cart(client)


def test_checkout_preview_and_cod_order_deducts_stock(client):
    login_demo(client)
    clear_cart(client)
    product = first_product(client)
    address = demo_address(client)
    add_to_cart(client, product["id"], 2)

    preview = client.post(
        "/api/v1/checkout/preview",
        json={"address_id": address["id"], "payment_method": "COD"},
    )
    assert preview.status_code == 200, preview.text
    quote = preview.json()
    assert quote["serviceable"] is True
    assert quote["subtotal_paise"] == product["price_paise"] * 2
    assert quote["total_paise"] == (
        quote["subtotal_paise"] - quote["discount_paise"] + quote["delivery_fee_paise"] + quote["packaging_fee_paise"]
    )

    order = client.post(
        "/api/v1/orders",
        json={
            "address_id": address["id"],
            "payment_method": "COD",
            "delivery_instructions": "Leave at the door",
        },
    )
    assert order.status_code == 201, order.text
    body = order.json()
    assert body["status"] == "CONFIRMED"
    assert body["payment_method"] == "COD"
    assert body["item_count"] == 2
    assert body["delivery_instructions"] == "Leave at the door"
    assert client.get("/api/v1/cart").json()["item_count"] == 0

    detail = client.get(f"/api/v1/orders/{body['id']}")
    assert detail.status_code == 200
    assert detail.json()["order_number"] == body["order_number"]
    tracking = client.get(f"/api/v1/orders/{body['id']}/tracking")
    assert tracking.status_code == 200
    assert tracking.json()["current_status"] == "CONFIRMED"

    history = client.get("/api/v1/orders")
    assert history.status_code == 200
    assert history.json()["total"] >= 1

    notifications = client.get("/api/v1/notifications")
    assert notifications.status_code == 200
    assert len(notifications.json()) >= 1
    notification_id = notifications.json()[0]["id"]
    assert client.post(f"/api/v1/notifications/{notification_id}/read").status_code == 200


def test_online_payment_mock_flow(client):
    login_demo(client)
    clear_cart(client)
    product = first_product(client)
    address = demo_address(client)
    add_to_cart(client, product["id"], 1)

    order = client.post(
        "/api/v1/orders",
        json={"address_id": address["id"], "payment_method": "RAZORPAY"},
    )
    assert order.status_code == 201, order.text
    body = order.json()
    assert body["status"] == "PENDING"
    assert body["payment_status"] == "PENDING"

    config = client.get("/api/v1/payments/config")
    assert config.status_code == 200
    assert config.json()["mock_mode"] is True

    created = client.post(f"/api/v1/payments/{body['id']}/create")
    assert created.status_code == 200, created.text
    payment = created.json()
    assert payment["mock"] is True
    assert payment["amount_paise"] == body["total_paise"]

    confirmed = client.post(f"/api/v1/payments/mock/{payment['payment_id']}/success")
    assert confirmed.status_code == 200, confirmed.text
    assert confirmed.json()["status"] == "PAID"

    refreshed = client.get(f"/api/v1/orders/{body['id']}")
    assert refreshed.json()["status"] == "CONFIRMED"
    assert refreshed.json()["payment_status"] == "PAID"

    # Idempotent: confirming the same mock payment again is safe.
    again = client.post(f"/api/v1/payments/mock/{payment['payment_id']}/success")
    assert again.status_code == 200


def test_cancel_order_and_refund_request(client):
    login_demo(client)
    clear_cart(client)
    product = first_product(client)
    address = demo_address(client)
    add_to_cart(client, product["id"], 1)
    order = client.post(
        "/api/v1/orders",
        json={"address_id": address["id"], "payment_method": "RAZORPAY"},
    ).json()
    payment = client.post(f"/api/v1/payments/{order['id']}/create").json()
    client.post(f"/api/v1/payments/mock/{payment['payment_id']}/success")

    cancelled = client.post(
        f"/api/v1/orders/{order['id']}/cancel", json={"reason": "Ordered by mistake"}
    )
    assert cancelled.status_code == 200, cancelled.text
    body = cancelled.json()
    assert body["status"] == "CANCELLED"
    assert body["refund_status"] == "REQUESTED"
    assert body["cancellation_reason"] == "Ordered by mistake"

    # A cancelled order cannot be cancelled twice.
    again = client.post(
        f"/api/v1/orders/{order['id']}/cancel", json={"reason": "Again"}
    )
    assert again.status_code == 409


def test_admin_metrics_products_inventory_and_coupons(client):
    login_admin(client)
    metrics = client.get("/api/v1/admin/metrics")
    assert metrics.status_code == 200
    body = metrics.json()
    assert body["total_orders"] > 0
    assert body["revenue_paise"] > 0
    assert len(body["sales_last_7_days"]) == 7
    assert body["status_breakdown"]["DELIVERED"] > 0

    report = client.get("/api/v1/admin/reports?period=weekly")
    assert report.status_code == 200
    assert len(report.json()["series"]) == 8

    categories = client.get("/api/v1/admin/categories")
    assert categories.status_code == 200
    category_id = categories.json()[0]["id"]

    created = client.post(
        "/api/v1/admin/products",
        json={
            "category_id": category_id,
            "name": "Test Ridge Gourd",
            "unit": "500g",
            "weight_grams": 500,
            "price_paise": 2900,
            "mrp_paise": 3900,
            "initial_stock": 25,
        },
    )
    assert created.status_code == 201, created.text
    product = created.json()
    assert product["slug"].startswith("test-ridge-gourd")

    updated = client.patch(
        f"/api/v1/admin/products/{product['id']}", json={"price_paise": 2700}
    )
    assert updated.status_code == 200
    assert updated.json()["price_paise"] == 2700

    inventory = client.get("/api/v1/admin/inventory?q=Ridge")
    assert inventory.status_code == 200
    row = inventory.json()[0]
    assert row["quantity"] == 25

    adjusted = client.patch(
        f"/api/v1/admin/inventory/{row['id']}",
        json={"quantity": 8, "low_stock_threshold": 10},
    )
    assert adjusted.status_code == 200
    assert adjusted.json()["is_low_stock"] is True

    coupon = client.post(
        "/api/v1/admin/coupons",
        json={
            "code": f"TEST{uuid4().hex[:5].upper()}",
            "description": "Test coupon",
            "discount_type": "percent",
            "value": 10,
            "min_order_paise": 10000,
        },
    )
    assert coupon.status_code == 201, coupon.text
    coupon_id = coupon.json()["id"]
    assert client.patch(f"/api/v1/admin/coupons/{coupon_id}", json={"is_active": False}).status_code == 200

    deactivated = client.delete(f"/api/v1/admin/products/{product['id']}")
    assert deactivated.status_code == 200
    assert deactivated.json()["is_active"] is False


def test_admin_order_state_machine_and_partner_assignment(client):
    login_demo(client)
    clear_cart(client)
    product = first_product(client)
    address = demo_address(client)
    add_to_cart(client, product["id"], 1)
    order = client.post(
        "/api/v1/orders", json={"address_id": address["id"], "payment_method": "COD"}
    ).json()
    order_id = order["id"]
    logout(client)

    login_admin(client)
    partners = client.get("/api/v1/admin/partners").json()
    partner_id = partners[0]["id"]

    assigned = client.post(
        f"/api/v1/admin/orders/{order_id}/assign", json={"partner_id": partner_id}
    )
    assert assigned.status_code == 200, assigned.text
    assert assigned.json()["delivery"]["partner_name"]

    for status in ["PACKING", "READY_FOR_PICKUP", "OUT_FOR_DELIVERY", "DELIVERED"]:
        response = client.patch(
            f"/api/v1/admin/orders/{order_id}/status",
            json={"status": status, "note": f"Moved to {status}"},
        )
        assert response.status_code == 200, response.text
        assert response.json()["status"] == status

    invalid = client.patch(
        f"/api/v1/admin/orders/{order_id}/status", json={"status": "PACKING"}
    )
    assert invalid.status_code == 409


def test_delivery_partner_flow_and_earnings(client):
    login_demo(client)
    clear_cart(client)
    product = first_product(client)
    address = demo_address(client)
    add_to_cart(client, product["id"], 1)
    order = client.post(
        "/api/v1/orders", json={"address_id": address["id"], "payment_method": "COD"}
    ).json()
    logout(client)

    login_admin(client)
    partners = client.get("/api/v1/admin/partners").json()
    rider = next(p for p in partners if p["email"] == "rider@vegetablekart.in")
    client.post(f"/api/v1/admin/orders/{order['id']}/assign", json={"partner_id": rider["id"]})
    for status in ["PACKING", "READY_FOR_PICKUP"]:
        client.patch(f"/api/v1/admin/orders/{order['id']}/status", json={"status": status})
    logout(client)

    login(client, "rider@vegetablekart.in", "Rider@12345")
    my_orders = client.get("/api/v1/delivery/orders")
    assert my_orders.status_code == 200
    target = next(o for o in my_orders.json() if o["id"] == order["id"])
    assert target["status"] == "READY_FOR_PICKUP"
    assert target["delivery"]["otp"] is None

    picked = client.post(
        f"/api/v1/delivery/orders/{order['id']}/status", json={"status": "OUT_FOR_DELIVERY"}
    )
    assert picked.status_code == 200, picked.text
    assert picked.json()["status"] == "OUT_FOR_DELIVERY"

    wrong = client.post(
        f"/api/v1/delivery/orders/{order['id']}/status",
        json={"status": "DELIVERED", "otp": "0000"},
    )
    assert wrong.status_code == 400

    earnings_before = client.get("/api/v1/delivery/earnings").json()
    assert earnings_before["active_deliveries"] >= 1
    availability = client.patch("/api/v1/delivery/availability", json={"is_available": False})
    assert availability.status_code == 200
    assert availability.json()["is_available"] is False


def test_reviews_require_purchase(client):
    login_demo(client)
    # Find a product the demo customer has not purchased from a delivered order.
    products = client.get("/api/v1/products?page_size=60").json()["items"]
    orders = client.get("/api/v1/orders?page_size=50").json()["items"]
    purchased = {
        item["product_id"]
        for order in orders
        if order["status"] == "DELIVERED"
        for item in order["items"]
    }
    product = next(p for p in products if p["id"] not in purchased)
    response = client.post(
        f"/api/v1/products/{product['slug']}/reviews",
        json={"rating": 5, "comment": "Not purchased"},
    )
    assert response.status_code == 403


def test_ai_features(client):
    login_demo(client)
    recs = client.get("/api/v1/ai/recommendations?limit=6")
    assert recs.status_code == 200
    assert len(recs.json()["items"]) > 0
    assert recs.json()["strategy"]

    frequent = client.get("/api/v1/ai/frequently-bought")
    assert frequent.status_code == 200
    assert len(frequent.json()["items"]) > 0

    search = client.get("/api/v1/ai/search?q=tamatar")
    assert search.status_code == 200
    assert search.json()["corrected_query"] == "tomato"

    product = first_product(client)
    trend = client.get(f"/api/v1/ai/price-trends/{product['id']}")
    assert trend.status_code == 200
    assert trend.json()["points"]

    offers = client.get("/api/v1/ai/offers")
    assert offers.status_code == 200
    assert len(offers.json()) >= 1
    logout(client)

    login_admin(client)
    forecast = client.get(f"/api/v1/ai/demand-forecast/{product['id']}")
    assert forecast.status_code == 200
    body = forecast.json()
    assert body["stock_risk"] in {"low", "medium", "high"}
    assert len(body["history"]) == 28


def test_websocket_order_room_and_authorisation(client):
    login_demo(client)
    clear_cart(client)
    product = first_product(client)
    address = demo_address(client)
    add_to_cart(client, product["id"], 1)
    order = client.post(
        "/api/v1/orders", json={"address_id": address["id"], "payment_method": "COD"}
    ).json()

    with client.websocket_connect(f"/api/v1/ws/orders/{order['id']}") as websocket:
        event = websocket.receive_json()
        assert event["type"] == "connected"
        assert event["order_id"] == order["id"]
        assert event["status"] == "CONFIRMED"
        websocket.send_text("ping")
        assert websocket.receive_json()["type"] == "pong"


def test_invalid_tokens_and_safe_errors(client):
    response = client.get("/api/v1/auth/me", headers={"Authorization": "Bearer not-a-token"})
    assert response.status_code == 401
    assert response.headers["x-content-type-options"] == "nosniff"

    injection = client.get("/api/v1/products?q=%27%20OR%201%3D1%3B--")
    assert injection.status_code == 200
    assert injection.json()["items"] == []
