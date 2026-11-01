const { test } = require('node:test');
const assert = require('node:assert/strict');
const { decreaseCartItem, removeCartItem } = require('./cart-utils');

test('removes a whole item and preserves the original cart', () => {
  const cart = { '12_M': 3, '13_S': 1 };

  assert.deepEqual(removeCartItem(cart, '12_M'), { '13_S': 1 });
  assert.deepEqual(cart, { '12_M': 3, '13_S': 1 });
});

test('decreases a quantity and removes an item at one', () => {
  assert.deepEqual(decreaseCartItem({ '12_M': 3 }, '12_M'), { '12_M': 2 });
  assert.deepEqual(decreaseCartItem({ '12_M': 1 }, '12_M'), {});
});
