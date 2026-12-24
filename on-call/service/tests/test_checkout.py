"""Tests for the checkout service. Run them with:

    python -m unittest discover -s on-call/service/tests
"""

import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from checkout import Item, checkout  # noqa: E402


class Checkout(unittest.TestCase):
    def test_no_discount_under_free_shipping(self):
        t = checkout([Item("Mug", 12.00, 2)])
        self.assertEqual(t.items, 24.00)
        self.assertEqual(t.discount, 0.00)
        self.assertEqual(t.shipping, 5.00)
        self.assertEqual(t.tax, 1.92)
        self.assertEqual(t.total, 30.92)

    def test_free_shipping_from_fifty(self):
        t = checkout([Item("Lamp", 50.00)])
        self.assertEqual(t.shipping, 0.00)
        self.assertEqual(t.total, 54.00)

    def test_unknown_code(self):
        with self.assertRaises(ValueError):
            checkout([Item("Mug", 12.00)], "NOPE")

    def test_percentage_discount_over_free_shipping(self):
        t = checkout([Item("Desk Chair", 200.00)], "FRIENDS25")
        self.assertEqual(t.items, 200.00)
        self.assertEqual(t.discount, 50.00)
        self.assertEqual(t.shipping, 0.00)
        self.assertEqual(t.tax, 12.00)
        self.assertEqual(t.total, 162.00)

    def test_percentage_discount_under_free_shipping(self):
        t = checkout([Item("Mug", 12.00)], "WELCOME10")
        self.assertEqual(t.items, 12.00)
        self.assertEqual(t.discount, 1.20)
        self.assertEqual(t.shipping, 5.00)
        self.assertEqual(t.tax, 0.86)
        self.assertEqual(t.total, 16.66)


if __name__ == "__main__":
    unittest.main()
