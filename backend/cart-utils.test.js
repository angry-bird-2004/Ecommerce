const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  decreaseCartItem,
  removeCartItem,
  removePurchasedCartItems,
} = require('./cart-utils');

test('removes a whole item and preserves the original cart', () => {
  const cart = { '12_M': 3, '13_S': 1 };

  assert.deepEqual(removeCartItem(cart, '12_M'), { '13_S': 1 });
  assert.deepEqual(cart, { '12_M': 3, '13_S': 1 });
});

test('decreases a quantity and removes an item at one', () => {
  assert.deepEqual(decreaseCartItem({ '12_M': 3 }, '12_M'), { '12_M': 2 });
  assert.deepEqual(decreaseCartItem({ '12_M': 1 }, '12_M'), {});
});

test('removes only purchased quantities from the cart snapshot', () => {
  const cart = { '12_M': 4, '13_default': 1, '14_128%20GB_blue': 2 };
  const purchased = [
    { productId: 12, size: 'M', quantity: 2 },
    { productId: 13, quantity: 1 },
    { productId: 14, variant: '128 GB_blue', quantity: 1 },
  ];

  assert.deepEqual(removePurchasedCartItems(cart, purchased), {
    '12_M': 2,
    '14_128%20GB_blue': 1,
  });
  assert.deepEqual(cart, { '12_M': 4, '13_default': 1, '14_128%20GB_blue': 2 });
});
