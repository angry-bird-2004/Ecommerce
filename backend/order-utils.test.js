const { test } = require('node:test');
const assert = require('node:assert/strict');
const { buildOrderSnapshot } = require('./order-utils');

const products = [
  {
    id: 8,
    name: 'Linen Shirt',
    new_price: 1500,
    old_price: 2000,
    image: '/shirt.png',
    sizes: [{ size: 'M', stock: 3 }],
  },
  {
    id: 9,
    name: 'Smartphone',
    new_price: 50000,
    image: '/phone.png',
    variants: [{ label: '128 GB_blue', stock: 2 }],
  },
  {
    id: 10,
    name: 'Car',
    new_price: 1000000,
    image: '/car.png',
    purchaseMode: 'inquiry',
  },
  {
    id: 11,
    name: 'Appliance',
    new_price: 12000,
    image: '/appliance.png',
    stock: 4,
  },
];

test('builds a price snapshot from database product values', () => {
  assert.deepEqual(buildOrderSnapshot({ '8_M': 2 }, products), {
    products: [{
      productId: 8,
      name: 'Linen Shirt',
      price: 1500,
      regularPrice: 2000,
      discountPercent: 25,
      productDiscount: 1000,
      quantity: 2,
      image: '/shirt.png',
      size: 'M',
    }],
    totalPrice: 3000,
  });
});

test('rejects empty or malformed cart entries', () => {
  assert.throws(() => buildOrderSnapshot({}, products), /Your cart is empty/);
  assert.throws(() => buildOrderSnapshot({ '8_M': 1.5 }, products), /invalid item or quantity/);
  assert.throws(() => buildOrderSnapshot({ '8_unknown': 1 }, products), /Not enough stock/);
});

test('rejects deleted products and insufficient size stock', () => {
  assert.throws(() => buildOrderSnapshot({ '999_M': 1 }, products), /no longer available/);
  assert.throws(() => buildOrderSnapshot({ '8_M': 4 }, products), /Not enough stock/);
});

test('rejects products hidden from the store even when already in a cart', () => {
  const hiddenProduct = { ...products[3], available: false };
  assert.throws(
    () => buildOrderSnapshot({ '11_default': 1 }, [hiddenProduct]),
    /no longer available/
  );
});

test('builds order snapshots for arbitrary variants and products without variants', () => {
  const result = buildOrderSnapshot({
    '9_128%20GB_blue': 1,
    '11_default': 2,
  }, products);
  assert.deepEqual(result.products.map(({ name, quantity, variant }) => ({
    name,
    quantity,
    variant,
  })), [
    { name: 'Smartphone', quantity: 1, variant: '128 GB_blue' },
    { name: 'Appliance', quantity: 2, variant: undefined },
  ]);
  assert.equal(result.totalPrice, 74000);
});

test('rejects inquiry-only products and insufficient generic stock', () => {
  assert.throws(() => buildOrderSnapshot({ '10_default': 1 }, products), /requires an inquiry/);
  assert.throws(() => buildOrderSnapshot({ '11_default': 5 }, products), /Not enough stock/);
});
