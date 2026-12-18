import {
  decreaseCartItem,
  calculateCartPricing,
  getCartItemsWithDetails,
  getCartAmount,
  getCartItemCount,
  getProductDiscountPercent,
  makeCartKey,
  normalizeCart,
  parseCartKey,
  removeCartItem,
} from './cart';

test('normalizes invalid cart quantities without changing valid entries', () => {
  expect(normalizeCart({ '12_M': 2, '13_S': 0, '14_L': -1, invalid: '4' })).toEqual({ '12_M': 2 });
});

test('calculates cart quantity and total while ignoring deleted products', () => {
  const cart = { '12_M': 2, '13_S': 1 };
  const products = [
    { id: 12, new_price: 1500 },
    { id: 13, new_price: 800 },
  ];

  expect(getCartItemCount(cart)).toBe(3);
  expect(getCartAmount(cart, products)).toBe(3800);
  expect(getCartAmount(cart, [])).toBe(0);
});

test('removes a whole item regardless of its quantity', () => {
  expect(removeCartItem({ '12_M': 4, '13_S': 1 }, '12_M')).toEqual({ '13_S': 1 });
});

test('decreases a quantity and removes the item when it reaches zero', () => {
  expect(decreaseCartItem({ '12_M': 3 }, '12_M')).toEqual({ '12_M': 2 });
  expect(decreaseCartItem({ '12_M': 1 }, '12_M')).toEqual({});
});

test('ignores malformed quantities in cart totals', () => {
  expect(getCartItemCount({ '12_M': 2, '13_S': '4' })).toBe(2);
  expect(getCartAmount({ '12_M': 2, '13_S': '4' }, [{ id: 12, new_price: 1500 }])).toBe(3000);
});

test('cart keys preserve flexible option labels', () => {
  const key = makeCartKey(12, '128 GB_blue');
  expect(parseCartKey(key)).toEqual({ productId: 12, option: '128 GB_blue' });
  expect(parseCartKey('12_M')).toEqual({ productId: 12, option: 'M' });
  expect(parseCartKey('bad_key')).toBeNull();
});

test('keeps deleted products identifiable so stale cart entries can be removed', () => {
  expect(getCartItemsWithDetails(
    { '12_M': 2, '13_default': 1 },
    [{ id: 12, name: 'Shirt', new_price: 1500 }]
  )).toEqual([
    {
      cartKey: '12_M',
      product: { id: 12, name: 'Shirt', new_price: 1500 },
      productId: 12,
      variant: 'M',
      variantLabel: 'M',
      quantity: 2,
      total: 3000,
      unavailable: false,
    },
    {
      cartKey: '13_default',
      product: undefined,
      productId: 13,
      variant: 'default',
      variantLabel: 'Standard',
      quantity: 1,
      total: 0,
      unavailable: true,
    },
  ]);
});

test('calculates product discounts, order discounts, shipping, and final cart total', () => {
  expect(calculateCartPricing(
    { '12_M': 2, '13_default': 1 },
    [
      { id: 12, new_price: 80, old_price: 100 },
      { id: 13, new_price: 50, old_price: 50 },
    ],
    { shippingFee: 15, freeShippingThreshold: 0, orderDiscountPercent: 10 }
  )).toEqual({
    subtotal: 250,
    productDiscount: 40,
    discountedSubtotal: 210,
    orderDiscountPercent: 10,
    orderDiscountAmount: 21,
    shippingFee: 15,
    totalPrice: 204,
  });
});

test('applies free shipping at the configured cart threshold', () => {
  const pricing = calculateCartPricing(
    { '12_default': 2 },
    [{ id: 12, new_price: 100, old_price: 125 }],
    { shippingFee: 25, freeShippingThreshold: 200, orderDiscountPercent: 0 }
  );
  expect(pricing.shippingFee).toBe(0);
  expect(pricing.subtotal).toBe(250);
  expect(pricing.discountedSubtotal).toBe(200);
  expect(pricing.productDiscount).toBe(50);
  expect(pricing.totalPrice).toBe(200);
});

test('preserves fractional product discount percentages', () => {
  expect(getProductDiscountPercent(100, 99.9)).toBe(0.1);
  expect(getProductDiscountPercent(100, 100)).toBe(0);
});
