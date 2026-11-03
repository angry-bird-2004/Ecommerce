const { test } = require('node:test');
const assert = require('node:assert/strict');
const { calculateOrderPricing, normalizeStoreSettings } = require('./pricing-utils');

test('calculates sale savings, order discount, shipping, and final total', () => {
  assert.deepEqual(calculateOrderPricing([
    { price: 80, regularPrice: 100, quantity: 2 },
    { price: 50, regularPrice: 50, quantity: 1 },
  ], {
    shippingFee: 15,
    freeShippingThreshold: 0,
    orderDiscountPercent: 10,
  }), {
    subtotal: 250,
    productDiscount: 40,
    discountedSubtotal: 210,
    orderDiscountPercent: 10,
    orderDiscountAmount: 21,
    shippingFee: 15,
    totalPrice: 204,
  });
});

test('waives shipping at the configured discounted subtotal threshold', () => {
  const result = calculateOrderPricing(
    [{ price: 100, regularPrice: 125, quantity: 2 }],
    { shippingFee: 25, freeShippingThreshold: 200, orderDiscountPercent: 0 }
  );
  assert.equal(result.subtotal, 250);
  assert.equal(result.discountedSubtotal, 200);
  assert.equal(result.productDiscount, 50);
  assert.equal(result.shippingFee, 0);
  assert.equal(result.totalPrice, 200);
});

test('allows an order adjustment to remove shipping and replace the order discount', () => {
  const products = [
    { price: 80, regularPrice: 100, quantity: 2 },
    { price: 50, regularPrice: 50, quantity: 1 },
  ];
  const updated = calculateOrderPricing(products, {
    shippingFee: 0,
    freeShippingThreshold: 0,
    orderDiscountPercent: 0,
  });
  assert.equal(updated.productDiscount, 40);
  assert.equal(updated.orderDiscountAmount, 0);
  assert.equal(updated.shippingFee, 0);
  assert.equal(updated.totalPrice, 210);
});

test('recalculates the bill when an individual order product price changes', () => {
  const updated = calculateOrderPricing([
    { price: 60, regularPrice: 100, quantity: 2 },
    { price: 50, regularPrice: 50, quantity: 1 },
  ], {
    shippingFee: 10,
    freeShippingThreshold: 0,
    orderDiscountPercent: 10,
  });
  assert.equal(updated.subtotal, 250);
  assert.equal(updated.productDiscount, 80);
  assert.equal(updated.discountedSubtotal, 170);
  assert.equal(updated.orderDiscountAmount, 17);
  assert.equal(updated.shippingFee, 10);
  assert.equal(updated.totalPrice, 163);
});

test('validates shipping and discount settings', () => {
  assert.throws(() => normalizeStoreSettings({
    shippingFee: -1,
    freeShippingThreshold: 0,
    orderDiscountPercent: 0,
  }), /shippingFee/);
  assert.throws(() => normalizeStoreSettings({
    shippingFee: 0,
    freeShippingThreshold: 0,
    orderDiscountPercent: 101,
  }), /orderDiscountPercent/);
});
