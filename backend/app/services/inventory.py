from __future__ import annotations

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.models import Inventory, Order, Product, User, UserRole, Warehouse
from app.services.notifications import notify_admins


def warehouse_for_pincode(db: Session, pincode: str) -> Warehouse | None:
    warehouses = db.scalars(select(Warehouse).where(Warehouse.is_active.is_(True))).all()
    for warehouse in warehouses:
        if pincode in (warehouse.serviceable_pincodes or []):
            return warehouse
    # Hyderabad-first fallback: a 500xxx pincode is served by the first active
    # Hyderabad dark store. New cities should configure explicit pincode lists.
    if pincode.startswith("500"):
        for warehouse in warehouses:
            if warehouse.city.lower() == "hyderabad":
                return warehouse
    return None


def eta_for_warehouse(warehouse: Warehouse) -> int:
    # Prep time plus a small last-mile buffer. A maps provider can replace this
    # with distance-based ETA without changing the API contract.
    return max(10, min(30, warehouse.avg_prep_minutes + 8))


def inventory_for(
    db: Session, product_id: str, warehouse_id: str, *, lock: bool = False
) -> Inventory | None:
    query = select(Inventory).where(
        Inventory.product_id == product_id, Inventory.warehouse_id == warehouse_id
    )
    if lock and db.bind and db.bind.dialect.name != "sqlite":
        query = query.with_for_update()
    return db.scalar(query)


def available_for(db: Session, product_id: str, warehouse_id: str) -> int:
    inventory = inventory_for(db, product_id, warehouse_id)
    return inventory.available_quantity if inventory else 0


def reserve_order_stock(db: Session, order: Order) -> None:
    """Hold stock for a newly placed order. Raises 409 on any shortfall."""
    for item in order.items:
        if not item.product_id:
            continue
        inventory = inventory_for(db, item.product_id, order.warehouse_id, lock=True)
        if inventory is None or inventory.available_quantity < item.quantity:
            product = db.get(Product, item.product_id)
            name = product.name if product else item.product_name
            raise HTTPException(
                status_code=409,
                detail=f"{name} just went out of stock. Please update your cart.",
            )
    for item in order.items:
        if not item.product_id:
            continue
        inventory = inventory_for(db, item.product_id, order.warehouse_id, lock=True)
        if inventory:
            inventory.reserved_quantity += item.quantity


def deduct_order_stock(db: Session, order: Order) -> None:
    if order.stock_deducted:
        return
    for item in order.items:
        if not item.product_id:
            continue
        inventory = inventory_for(db, item.product_id, order.warehouse_id, lock=True)
        if inventory is None:
            continue
        inventory.quantity = max(0, inventory.quantity - item.quantity)
        inventory.reserved_quantity = max(0, inventory.reserved_quantity - item.quantity)
        if inventory.available_quantity <= inventory.low_stock_threshold:
            product = db.get(Product, item.product_id)
            notify_admins(
                db,
                title="Low stock alert",
                message=(
                    f"{product.name if product else item.product_name} is low at "
                    f"{order.warehouse.name if order.warehouse else 'the dark store'} "
                    f"({inventory.available_quantity} left)."
                ),
                type="inventory",
            )
    order.stock_deducted = True


def release_order_stock(db: Session, order: Order, *, restore: bool | None = None) -> None:
    """Release a reservation, or restore on-hand stock if it was deducted."""
    if restore is None:
        restore = order.stock_deducted
    for item in order.items:
        if not item.product_id:
            continue
        inventory = inventory_for(db, item.product_id, order.warehouse_id, lock=True)
        if inventory is None:
            continue
        if restore:
            inventory.quantity += item.quantity
            inventory.reserved_quantity = max(0, inventory.reserved_quantity - item.quantity)
        else:
            inventory.reserved_quantity = max(0, inventory.reserved_quantity - item.quantity)
    if restore:
        order.stock_deducted = False


def adjust_inventory(
    db: Session,
    *,
    product_id: str,
    warehouse_id: str,
    quantity: int | None = None,
    low_stock_threshold: int | None = None,
    expiry_date=None,
) -> Inventory:
    inventory = inventory_for(db, product_id, warehouse_id)
    if inventory is None:
        inventory = Inventory(product_id=product_id, warehouse_id=warehouse_id, quantity=0)
        db.add(inventory)
    if quantity is not None:
        if quantity < inventory.reserved_quantity:
            raise HTTPException(
                status_code=409,
                detail="Quantity cannot be lower than currently reserved stock",
            )
        inventory.quantity = quantity
    if low_stock_threshold is not None:
        inventory.low_stock_threshold = low_stock_threshold
    if expiry_date is not None:
        inventory.expiry_date = expiry_date
    return inventory


def low_stock_rows(db: Session):
    rows = db.execute(
        select(Inventory, Product, Warehouse)
        .join(Product, Inventory.product_id == Product.id)
        .join(Warehouse, Inventory.warehouse_id == Warehouse.id)
        .where(Product.is_active.is_(True))
    ).all()
    return [
        (inv, product, warehouse)
        for inv, product, warehouse in rows
        if inv.available_quantity <= inv.low_stock_threshold
    ]


def ensure_serviceable(db: Session, pincode: str) -> Warehouse:
    warehouse = warehouse_for_pincode(db, pincode)
    if warehouse is None:
        raise HTTPException(
            status_code=422,
            detail="We do not deliver to this pincode yet. We are expanding across Hyderabad.",
        )
    return warehouse


def ensure_customer(user: User) -> None:
    if user.role != UserRole.CUSTOMER.value:
        raise HTTPException(status_code=403, detail="This action is only available to customers")
