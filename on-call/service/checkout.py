"""A small checkout service: the total a customer pays for an order.

An order is a list of items, each with a price in dollars and a quantity.
A discount code takes a percentage off the items. Shipping is free from
$50 of items, after the discount; under that it costs a flat $5. Tax is
charged on the items after the discount, not on shipping.
"""

from dataclasses import dataclass

FREE_SHIPPING_FROM = 50.00
SHIPPING = 5.00
TAX_RATE = 0.08

# Discount codes and the percentage each takes off.
DISCOUNT_CODES = {
    "WELCOME10": 10,
    "FRIENDS25": 25,
}


@dataclass
class Item:
    name: str
    price: float
    quantity: int = 1


@dataclass
class Total:
    items: float
    discount: float
    shipping: float
    tax: float
    total: float


def subtotal(items: list[Item]) -> float:
    """What the items cost before any discount."""
    return sum(item.price * item.quantity for item in items)


def discount_for(code: str | None, amount: float) -> float:
    """How much a discount code takes off `amount`, in dollars."""
    if code is None:
        return 0.0
    percent = DISCOUNT_CODES.get(code.upper())
    if percent is None:
        raise ValueError(f"unknown discount code: {code}")
    return amount * percent / 100


def checkout(items: list[Item], code: str | None = None) -> Total:
    """The total for an order, with each part of it."""
    items_cost = subtotal(items)
    discount = discount_for(code, items_cost)
    after_discount = items_cost - discount
    shipping = 0.0 if after_discount >= FREE_SHIPPING_FROM else SHIPPING
    tax = after_discount * TAX_RATE
    return Total(
        items=round(items_cost, 2),
        discount=round(discount, 2),
        shipping=round(shipping, 2),
        tax=round(tax, 2),
        total=round(after_discount + shipping + tax, 2),
    )
