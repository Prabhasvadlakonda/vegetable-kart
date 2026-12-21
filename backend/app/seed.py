from __future__ import annotations

import math
from datetime import date, datetime, timedelta, timezone

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import hash_password
from app.db.models import (
    Address,
    Cart,
    Category,
    Coupon,
    Delivery,
    DeliveryPartner,
    Inventory,
    Order,
    OrderEvent,
    OrderItem,
    OrderStatus,
    Payment,
    PaymentStatus,
    PriceHistory,
    Product,
    RefundStatus,
    Review,
    User,
    UserRole,
    Warehouse,
)
from app.services.pricing import LinePricing, compute_breakdown, gst_component

CATEGORIES = [
    ("Leafy Vegetables", "leafy-vegetables", "🥬", "Farm-picked greens, delivered crisp.", "spinach"),
    ("Root Vegetables", "root-vegetables", "🥕", "Everyday roots for every kitchen.", "carrot"),
    ("Fresh Vegetables", "fresh-vegetables", "🥦", "Market-fresh vegetables, sorted daily.", "broccoli"),
    ("Fruits", "fruits", "🍎", "Sweet, ripe and ready to eat.", "apple"),
    ("Onions & Tomatoes", "onions-tomatoes", "🧅", "The essentials, always in stock.", "onion"),
    ("Organic Vegetables", "organic-vegetables", "🌱", "Certified organic picks.", "tomato"),
    ("Grocery Essentials", "grocery-essentials", "🥛", "Daily staples from trusted brands.", "milk"),
]

# name, slug, category slug, unit, grams, price, mrp, image key, organic, bestseller, fresh, shelf life, tax bps
PRODUCTS = [
    ("Spinach (Palak)", "spinach-palak", "leafy-vegetables", "250g", 250, 1800, 2500, "spinach", False, True, True, 3, 0),
    ("Coriander (Dhania)", "coriander-dhania", "leafy-vegetables", "100g", 100, 1200, 1500, "coriander", False, True, False, 3, 0),
    ("Mint (Pudina)", "mint-pudina", "leafy-vegetables", "100g", 100, 1200, 1500, "mint", False, False, True, 4, 0),
    ("Curry Leaves", "curry-leaves", "leafy-vegetables", "50g", 50, 1000, 1200, "coriander", False, False, False, 5, 0),
    ("Methi (Fenugreek)", "methi-fenugreek", "leafy-vegetables", "250g", 250, 2200, 3000, "spinach", False, False, False, 3, 0),
    ("Spring Onion", "spring-onion", "leafy-vegetables", "250g", 250, 2500, 3200, "coriander", False, False, True, 4, 0),
    ("Potato", "potato", "root-vegetables", "1kg", 1000, 3200, 4500, "potato", False, True, False, 20, 0),
    ("Sweet Potato", "sweet-potato", "root-vegetables", "500g", 500, 3500, 4500, "potato", False, False, False, 14, 0),
    ("Carrot (Ooty)", "carrot-ooty", "root-vegetables", "500g", 500, 3400, 4500, "carrot", False, False, False, 10, 0),
    ("Beetroot", "beetroot", "root-vegetables", "500g", 500, 2800, 3500, "carrot", False, False, False, 12, 0),
    ("White Radish", "white-radish", "root-vegetables", "500g", 500, 2200, 3000, "cauliflower", False, False, False, 8, 0),
    ("Ginger", "ginger", "root-vegetables", "250g", 250, 4000, 5200, "ginger", False, False, False, 21, 0),
    ("Garlic", "garlic", "root-vegetables", "250g", 250, 5500, 7000, "garlic", False, False, False, 30, 0),
    ("Green Capsicum", "green-capsicum", "fresh-vegetables", "500g", 500, 3500, 4800, "capsicum", False, False, False, 8, 0),
    ("Cucumber", "cucumber", "fresh-vegetables", "500g", 500, 2000, 2800, "cucumber", False, False, False, 7, 0),
    ("Broccoli", "broccoli", "fresh-vegetables", "250g", 250, 4900, 6500, "broccoli", False, False, True, 6, 0),
    ("Cauliflower", "cauliflower", "fresh-vegetables", "1 pc", 600, 3800, 5000, "cauliflower", False, False, False, 7, 0),
    ("Green Peas", "green-peas", "fresh-vegetables", "500g", 500, 4500, 6000, "peas", False, False, False, 6, 0),
    ("French Beans", "french-beans", "fresh-vegetables", "500g", 500, 3900, 5200, "peas", False, False, False, 7, 0),
    ("Brinjal (Baingan)", "brinjal", "fresh-vegetables", "500g", 500, 2800, 3800, "capsicum", False, False, False, 6, 0),
    ("Lady Finger (Bhindi)", "lady-finger", "fresh-vegetables", "500g", 500, 3200, 4200, "cucumber", False, False, False, 5, 0),
    ("Bottle Gourd", "bottle-gourd", "fresh-vegetables", "1 pc", 800, 2500, 3500, "cucumber", False, False, False, 10, 0),
    ("Cabbage", "cabbage", "fresh-vegetables", "1 pc", 900, 3000, 4000, "cauliflower", False, False, False, 12, 0),
    ("Sweet Corn", "sweet-corn", "fresh-vegetables", "2 pcs", 400, 4500, 5500, "peas", False, False, False, 5, 0),
    ("Apple (Shimla)", "apple-shimla", "fruits", "4 pcs", 600, 11900, 15000, "apple", False, True, False, 14, 0),
    ("Banana (Robusta)", "banana-robusta", "fruits", "6 pcs", 700, 4200, 5500, "banana", False, True, False, 5, 0),
    ("Mango (Banganapalli)", "mango-banganapalli", "fruits", "1kg", 1000, 14900, 19000, "mango", False, False, True, 6, 0),
    ("Orange (Nagpur)", "orange-nagpur", "fruits", "1kg", 1000, 8900, 11000, "orange", False, False, False, 10, 0),
    ("Green Grapes", "grapes-green", "fruits", "500g", 500, 6500, 8500, "grapes", False, False, False, 7, 0),
    ("Pomegranate", "pomegranate", "fruits", "2 pcs", 500, 9900, 13000, "pomegranate", False, False, False, 14, 0),
    ("Pineapple", "pineapple", "fruits", "1 pc", 900, 5900, 7500, "pineapple", False, False, False, 8, 0),
    ("Watermelon", "watermelon", "fruits", "1 pc", 2000, 4900, 7000, "watermelon", False, False, False, 10, 0),
    ("Strawberry", "strawberry", "fruits", "250g", 250, 8900, 12000, "strawberry", False, False, True, 4, 0),
    ("Lemon", "lemon", "fruits", "4 pcs", 200, 2000, 3000, "lemon", False, False, False, 12, 0),
    ("Avocado", "avocado", "fruits", "2 pcs", 400, 9900, 13000, "avocado", False, False, True, 7, 0),
    ("Onion", "onion", "onions-tomatoes", "1kg", 1000, 3800, 5000, "onion", False, True, False, 20, 0),
    ("Onion (Family Pack)", "onion-family-pack", "onions-tomatoes", "2kg", 2000, 7200, 9500, "onion", False, False, False, 20, 0),
    ("Tomato (Hybrid)", "tomato-hybrid", "onions-tomatoes", "500g", 500, 2400, 3500, "tomato", False, True, False, 6, 0),
    ("Tomato (Local)", "tomato-local", "onions-tomatoes", "1kg", 1000, 4200, 6000, "tomato", False, False, False, 5, 0),
    ("Cherry Tomatoes", "cherry-tomatoes", "onions-tomatoes", "250g", 250, 4900, 6500, "tomato", False, False, True, 6, 0),
    ("Organic Spinach", "organic-spinach", "organic-vegetables", "250g", 250, 3500, 4500, "spinach", True, False, True, 3, 0),
    ("Organic Tomato", "organic-tomato", "organic-vegetables", "500g", 500, 4500, 6000, "tomato", True, False, False, 5, 0),
    ("Organic Carrot", "organic-carrot", "organic-vegetables", "500g", 500, 5500, 7000, "carrot", True, False, False, 10, 0),
    ("Organic Banana", "organic-banana", "organic-vegetables", "6 pcs", 700, 6500, 8000, "banana", True, False, False, 5, 0),
    ("Organic Capsicum", "organic-capsicum", "organic-vegetables", "500g", 500, 6500, 8500, "capsicum", True, False, True, 8, 0),
    ("Farm Fresh Milk", "farm-fresh-milk", "grocery-essentials", "500ml", 500, 2800, 3000, "milk", False, True, False, 2, 500),
    ("Free Range Eggs", "free-range-eggs", "grocery-essentials", "6 pcs", 360, 4800, 6000, "eggs", False, False, False, 14, 0),
    ("Whole Wheat Bread", "whole-wheat-bread", "grocery-essentials", "400g", 400, 4500, 5000, "bread", False, False, False, 4, 500),
    ("Basmati Rice", "basmati-rice", "grocery-essentials", "1kg", 1000, 14900, 18000, "rice", False, False, False, 365, 500),
    ("Sunflower Oil", "sunflower-oil", "grocery-essentials", "1L", 1000, 13900, 17000, "oil", False, False, False, 180, 500),
    ("Malai Paneer", "malai-paneer", "grocery-essentials", "200g", 200, 9500, 11000, "paneer", False, False, True, 5, 500),
    ("Wild Forest Honey", "wild-forest-honey", "grocery-essentials", "250g", 250, 14900, 18000, "honey", False, False, False, 365, 500),
]

FRESHNESS = {
    "leafy-vegetables": "Harvested this morning",
    "root-vegetables": "Farm fresh, hand sorted",
    "fresh-vegetables": "Picked today",
    "fruits": "Naturally ripened",
    "onions-tomatoes": "Market fresh",
    "organic-vegetables": "Certified organic",
    "grocery-essentials": "Quality checked",
}


def _pincodes() -> list[str]:
    return [f"500{i:03d}" for i in range(1, 101)]


def _password() -> str:
    return hash_password(settings.demo_customer_password)


def seed_database(db: Session) -> bool:
    """Idempotent, realistic demo seed. Returns True when it inserted data."""
    if db.scalar(select(Product.id).limit(1)) is not None:
        return False

    now = datetime.now(timezone.utc)
    today = now.date()
    warehouses = [
        Warehouse(
            name="Gachibowli Fresh Hub",
            code="HYD-GCB",
            address="Plot 42, ISB Road, Gachibowli",
            city="Hyderabad",
            pincode="500032",
            latitude=17.4401,
            longitude=78.3489,
            serviceable_pincodes=_pincodes(),
            delivery_radius_km=9.0,
            avg_prep_minutes=6,
        ),
        Warehouse(
            name="Banjara Hills Fresh Hub",
            code="HYD-BJH",
            address="Road No. 12, Banjara Hills",
            city="Hyderabad",
            pincode="500034",
            latitude=17.4126,
            longitude=78.4392,
            serviceable_pincodes=_pincodes(),
            delivery_radius_km=8.0,
            avg_prep_minutes=7,
        ),
    ]
    db.add_all(warehouses)
    db.flush()

    categories: dict[str, Category] = {}
    for order, (name, slug, icon, description, image) in enumerate(CATEGORIES):
        category = Category(
            name=name,
            slug=slug,
            icon=icon,
            description=description,
            image_url=f"/products/{image}.jpg",
            sort_order=order,
        )
        db.add(category)
        categories[slug] = category
    db.flush()

    products: dict[str, Product] = {}
    for index, row in enumerate(PRODUCTS):
        (
            name,
            slug,
            category_slug,
            unit,
            grams,
            price,
            mrp,
            image,
            organic,
            bestseller,
            fresh,
            shelf_life,
            tax_bps,
        ) = row
        product = Product(
            category_id=categories[category_slug].id,
            name=name,
            slug=slug,
            description=f"Fresh {name.lower()} sourced from trusted farms around Hyderabad. {FRESHNESS[category_slug]}.",
            image_url=f"/products/{image}.jpg",
            unit=unit,
            weight_grams=grams,
            freshness_note=FRESHNESS[category_slug],
            is_organic=organic,
            is_bestseller=bestseller,
            is_fresh_arrival=fresh,
            price_paise=price,
            mrp_paise=mrp,
            cost_price_paise=round(price * 0.72),
            tax_rate_bps=tax_bps,
            shelf_life_days=shelf_life,
            rating_avg=round(4.2 + (index % 7) * 0.1, 1),
            rating_count=8 + (index * 7) % 40,
        )
        db.add(product)
        products[slug] = product
    db.flush()

    for index, product in enumerate(products.values()):
        for wh_index, warehouse in enumerate(warehouses):
            base = 45 + ((index * 13 + wh_index * 7) % 80)
            quantity = 5 if (index + wh_index) % 13 == 0 else base
            db.add(
                Inventory(
                    product_id=product.id,
                    warehouse_id=warehouse.id,
                    quantity=quantity,
                    reserved_quantity=0,
                    low_stock_threshold=10,
                    expiry_date=today + timedelta(days=max(2, product.shelf_life_days)),
                )
            )
        for week in range(8, 0, -1):
            variation = 1 + 0.018 * math.sin(index + week)
            price = max(100, int(round(product.price_paise * variation / 100) * 100))
            db.add(
                PriceHistory(
                    product_id=product.id,
                    price_paise=price,
                    recorded_at=now - timedelta(weeks=week),
                )
            )
        db.add(PriceHistory(product_id=product.id, price_paise=product.price_paise, recorded_at=now))

    coupons = [
        Coupon(
            code="FRESH50",
            description="50% off your fresh basket",
            discount_type="percent",
            value=50,
            min_order_paise=19900,
            max_discount_paise=5000,
            usage_limit=500,
            valid_from=now - timedelta(days=1),
            valid_until=now + timedelta(days=90),
        ),
        Coupon(
            code="VK100",
            description="Flat ₹100 off on ₹499+",
            discount_type="fixed",
            value=10000,
            min_order_paise=49900,
            usage_limit=300,
            valid_from=now - timedelta(days=1),
            valid_until=now + timedelta(days=60),
        ),
        Coupon(
            code="FIRST30",
            description="30% off your first order",
            discount_type="percent",
            value=30,
            min_order_paise=14900,
            max_discount_paise=6000,
            usage_limit=1000,
            first_order_only=True,
            valid_from=now - timedelta(days=1),
            valid_until=now + timedelta(days=120),
        ),
        Coupon(
            code="ORGANIC15",
            description="15% off organic picks",
            discount_type="percent",
            value=15,
            min_order_paise=29900,
            max_discount_paise=3000,
            usage_limit=200,
            valid_from=now - timedelta(days=1),
            valid_until=now + timedelta(days=45),
        ),
    ]
    db.add_all(coupons)

    admin = User(
        name="VK Admin",
        email=settings.admin_email.lower(),
        phone="+919000000001",
        password_hash=hash_password(settings.admin_password),
        role=UserRole.ADMIN.value,
    )
    demo = User(
        name="Aarav Mehta",
        email=settings.demo_customer_email.lower(),
        phone="+919876543210",
        password_hash=_password(),
        role=UserRole.CUSTOMER.value,
    )
    priya = User(
        name="Priya Sharma",
        email="priya@vegetablekart.in",
        phone="+919876543211",
        password_hash=_password(),
        role=UserRole.CUSTOMER.value,
    )
    arjun = User(
        name="Arjun Reddy",
        email="arjun@vegetablekart.in",
        phone="+919876543212",
        password_hash=_password(),
        role=UserRole.CUSTOMER.value,
    )
    db.add_all([admin, demo, priya, arjun])
    db.flush()
    for customer in (demo, priya, arjun):
        db.add(Cart(user_id=customer.id))

    addresses = {
        demo.id: Address(
            user_id=demo.id,
            label="Home",
            recipient_name="Aarav Mehta",
            phone="+919876543210",
            line1="Flat 704, Aparna Cyber Life",
            line2="Nallagandla",
            landmark="Near Oakridge School",
            city="Hyderabad",
            state="Telangana",
            pincode="500032",
            latitude=17.4698,
            longitude=78.3097,
            is_default=True,
        ),
        priya.id: Address(
            user_id=priya.id,
            label="Home",
            recipient_name="Priya Sharma",
            phone="+919876543211",
            line1="12-B, Jubilee Hills Check Post",
            line2="Road No. 36",
            city="Hyderabad",
            state="Telangana",
            pincode="500033",
            latitude=17.4239,
            longitude=78.4143,
            is_default=True,
        ),
        arjun.id: Address(
            user_id=arjun.id,
            label="Home",
            recipient_name="Arjun Reddy",
            phone="+919876543212",
            line1="3-6-450, Himayatnagar",
            line2="Near Telugu Academy",
            city="Hyderabad",
            state="Telangana",
            pincode="500029",
            latitude=17.4009,
            longitude=78.4867,
            is_default=True,
        ),
    }
    db.add_all(addresses.values())

    partners: list[DeliveryPartner] = []
    for name, email, phone, vehicle, number in [
        ("Ravi Kumar", settings.demo_partner_email.lower(), "+919900000101", "Bike", "TS09 EK 4521"),
        ("Suresh Yadav", "suresh@vegetablekart.in", "+919900000102", "Bike", "TS08 GH 9912"),
        ("Imran Ali", "imran@vegetablekart.in", "+919900000103", "Scooter", "TS10 AB 7734"),
    ]:
        user = User(
            name=name,
            email=email,
            phone=phone,
            password_hash=hash_password(settings.demo_partner_password),
            role=UserRole.DELIVERY_PARTNER.value,
        )
        db.add(user)
        db.flush()
        profile = DeliveryPartner(
            user_id=user.id,
            vehicle_type=vehicle,
            vehicle_number=number,
            license_number=f"TS{user.id[:6].upper()}",
            is_available=True,
            is_verified=True,
            rating=round(4.5 + (len(partners) * 0.15), 2),
        )
        db.add(profile)
        partners.append(profile)
    db.flush()

    # Historical and active orders for analytics, delivery and AI signals.
    customer_list = [demo, priya, arjun]
    product_list = list(products.values())
    order_index = 0
    for i in range(30):
        customer = customer_list[i % 3]
        address = addresses[customer.id]
        days_ago = 34 - i
        created = now - timedelta(days=days_ago, hours=(i * 3) % 12, minutes=(i * 7) % 60)
        chosen = [product_list[(i * 5 + offset * 7) % len(product_list)] for offset in range(3 + i % 3)]
        quantities = [1 + (i + offset) % 2 for offset in range(len(chosen))]
        order = _seed_order(
            db,
            order_index=order_index,
            customer=customer,
            address=address,
            products=chosen,
            quantities=quantities,
            created=created,
            status=OrderStatus.DELIVERED.value,
            partner=partners[i % len(partners)],
            warehouse=warehouses[i % 2],
            payment_method="COD" if i % 3 else "RAZORPAY",
            delivered=True,
        )
        order_index += 1

    active_specs = [
        (OrderStatus.READY_FOR_PICKUP.value, partners[0], warehouses[0], "COD", 0.3),
        (OrderStatus.OUT_FOR_DELIVERY.value, partners[0], warehouses[1], "RAZORPAY", 0.6),
        (OrderStatus.PACKING.value, None, warehouses[0], "COD", 0.2),
        (OrderStatus.CONFIRMED.value, None, warehouses[1], "RAZORPAY", 0.15),
    ]
    for status, partner, warehouse, method, hours_ago in active_specs:
        customer = customer_list[order_index % 3]
        created = now - timedelta(hours=hours_ago)
        chosen = [product_list[(order_index * 4 + k) % len(product_list)] for k in range(2)]
        _seed_order(
            db,
            order_index=order_index,
            customer=customer,
            address=addresses[customer.id],
            products=chosen,
            quantities=[1, 2],
            created=created,
            status=status,
            partner=partner,
            warehouse=warehouse,
            payment_method=method,
            delivered=False,
        )
        order_index += 1

    # One cancelled, paid order to demonstrate refunds.
    cancelled = _seed_order(
        db,
        order_index=order_index,
        customer=demo,
        address=addresses[demo.id],
        products=[products["broccoli"], products["strawberry"]],
        quantities=[1, 1],
        created=now - timedelta(days=2, hours=4),
        status=OrderStatus.CANCELLED.value,
        partner=None,
        warehouse=warehouses[0],
        payment_method="RAZORPAY",
        delivered=False,
    )
    cancelled.refund_status = RefundStatus.REQUESTED.value
    cancelled.cancellation_reason = "Customer changed their mind"
    cancelled.payment_status = PaymentStatus.PAID.value

    # A welcome notification and an admin low-stock alert.
    from app.db.models import Notification

    db.add(
        Notification(
            user_id=demo.id,
            title="Welcome to Vegetable Kart",
            message="Fresh vegetables and groceries at your door in 10–30 minutes. Use FIRST30 for 30% off.",
            type="system",
        )
    )
    db.add(
        Notification(
            user_id=admin.id,
            title="Low stock alert",
            message="A few perishables are below their threshold. Check Inventory.",
            type="inventory",
        )
    )

    db.flush()
    _seed_reviews(db, demo, products)
    db.commit()
    return True


def _seed_order(
    db: Session,
    *,
    order_index: int,
    customer: User,
    address: Address,
    products: list[Product],
    quantities: list[int],
    created: datetime,
    status: str,
    partner: DeliveryPartner | None,
    warehouse: Warehouse,
    payment_method: str,
    delivered: bool,
) -> Order:
    lines = [
        LinePricing(
            price_paise=product.price_paise,
            mrp_paise=product.mrp_paise,
            quantity=quantity,
            tax_rate_bps=product.tax_rate_bps,
        )
        for product, quantity in zip(products, quantities)
    ]
    breakdown = compute_breakdown(lines)
    order = Order(
        order_number=f"VK{created:%y%m%d}{order_index:04d}",
        user_id=customer.id,
        warehouse_id=warehouse.id,
        status=status,
        payment_method=payment_method,
        payment_status=PaymentStatus.PAID.value
        if (payment_method == "RAZORPAY" or delivered)
        else PaymentStatus.PENDING.value,
        subtotal_paise=breakdown.subtotal_paise,
        discount_paise=0,
        delivery_fee_paise=breakdown.delivery_fee_paise,
        packaging_fee_paise=breakdown.packaging_fee_paise,
        gst_paise=breakdown.gst_paise,
        total_paise=breakdown.total_paise,
        recipient_name=address.recipient_name,
        phone=address.phone,
        line1=address.line1,
        line2=address.line2,
        landmark=address.landmark,
        city=address.city,
        state=address.state,
        pincode=address.pincode,
        latitude=address.latitude,
        longitude=address.longitude,
        estimated_minutes=14,
        estimated_delivery_at=created + timedelta(minutes=14),
        created_at=created,
        updated_at=created,
        stock_deducted=status
        not in {OrderStatus.PENDING.value, OrderStatus.CANCELLED.value},
        confirmed_at=created + timedelta(minutes=1) if status != OrderStatus.PENDING.value else None,
        delivered_at=created + timedelta(minutes=16) if delivered else None,
    )
    if partner:
        order.delivery_partner_id = partner.id
    db.add(order)
    db.flush()
    for product, quantity in zip(products, quantities):
        order.items.append(
            OrderItem(
                product_id=product.id,
                product_name=product.name,
                product_slug=product.slug,
                image_url=product.image_url,
                unit=product.unit,
                quantity=quantity,
                unit_price_paise=product.price_paise,
                mrp_paise=product.mrp_paise,
                line_total_paise=product.price_paise * quantity,
                tax_rate_bps=product.tax_rate_bps,
            )
        )
    flow = [OrderStatus.PENDING.value, OrderStatus.CONFIRMED.value, OrderStatus.PACKING.value, OrderStatus.READY_FOR_PICKUP.value, OrderStatus.OUT_FOR_DELIVERY.value, OrderStatus.DELIVERED.value]
    if status == OrderStatus.CANCELLED.value:
        flow = [OrderStatus.PENDING.value, OrderStatus.CONFIRMED.value, OrderStatus.CANCELLED.value]
    elif status in flow:
        flow = flow[: flow.index(status) + 1]
    for step, step_status in enumerate(flow):
        order.events.append(
            OrderEvent(
                status=step_status,
                note=_seed_note(step_status),
                created_at=created + timedelta(minutes=step * 2),
            )
        )
    if status == OrderStatus.CANCELLED.value:
        order.events.append(
            OrderEvent(
                status=OrderStatus.CANCELLED.value,
                note="Cancelled by customer",
                created_at=created + timedelta(minutes=20),
            )
        )
    db.add(
        Payment(
            order_id=order.id,
            provider="mock" if payment_method == "RAZORPAY" else "cash",
            provider_order_id=f"seed_order_{order.id[:10]}",
            provider_payment_id=f"seed_pay_{order.id[:10]}",
            amount_paise=breakdown.total_paise,
            status=PaymentStatus.PAID.value
            if order.payment_status == PaymentStatus.PAID.value
            else PaymentStatus.PENDING.value,
            method=payment_method,
            verified_at=created + timedelta(minutes=1),
        )
    )
    if partner:
        delivery_status = "DELIVERED" if delivered else ("PICKED_UP" if status == OrderStatus.OUT_FOR_DELIVERY.value else "ASSIGNED")
        delivery = Delivery(
            order_id=order.id,
            partner_id=partner.id,
            status=delivery_status,
            distance_km=round(1.5 + (order_index % 6) * 0.7, 1),
            fee_paise=3000,
            otp=f"{1000 + (order_index * 37) % 9000}",
            assigned_at=created + timedelta(minutes=3),
            picked_up_at=created + timedelta(minutes=8) if status in {OrderStatus.OUT_FOR_DELIVERY.value, OrderStatus.DELIVERED.value} else None,
            delivered_at=created + timedelta(minutes=16) if delivered else None,
        )
        db.add(delivery)
        if delivered:
            partner.total_deliveries += 1
            partner.earnings_paise += 3000
    db.flush()
    return order


def _seed_note(status: str) -> str:
    return {
        "PENDING": "Order placed",
        "CONFIRMED": "Order confirmed",
        "PACKING": "Fresh items being packed",
        "READY_FOR_PICKUP": "Packed and waiting for the rider",
        "OUT_FOR_DELIVERY": "Rider picked up your order",
        "DELIVERED": "Handed over to customer",
        "CANCELLED": "Order cancelled",
    }.get(status, status)


def _seed_reviews(db: Session, demo: User, products: dict[str, Product]) -> None:
    review_products = ["tomato-hybrid", "spinach-palak", "banana-robusta", "farm-fresh-milk", "apple-shimla"]
    comments = [
        "Really fresh and well packed. Will order again.",
        "Good quality for the price. Delivered in 12 minutes.",
        "Exactly as shown. The greens stayed fresh for days.",
        "Reliable everyday purchase. Packaging was neat.",
        "Sweet and ripe. My family loved it.",
    ]
    for index, slug in enumerate(review_products):
        product = products[slug]
        db.add(
            Review(
                user_id=demo.id,
                product_id=product.id,
                rating=5 if index % 2 == 0 else 4,
                comment=comments[index],
            )
        )
    db.flush()
    rows = db.execute(
        select(Review.product_id, func.avg(Review.rating), func.count(Review.id)).group_by(Review.product_id)
    ).all()
    for product_id, avg, count in rows:
        product = db.get(Product, product_id)
        if product:
            product.rating_avg = round(float(avg), 2)
            product.rating_count = int(count)
