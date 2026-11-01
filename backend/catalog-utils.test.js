const { test } = require('node:test');
const assert = require('node:assert/strict');
const { encodeCartKey, normalizeProductOptions, parseCartKey } = require('./catalog-utils');

test('cart keys encode and parse flexible option labels', () => {
  const key = encodeCartKey(42, '128 GB_blue');
  assert.deepEqual(parseCartKey(key), { productId: 42, option: '128 GB_blue' });
  assert.deepEqual(parseCartKey('42_M'), { productId: 42, option: 'M' });
});

test('rejects malformed or oversized cart key options', () => {
  assert.equal(parseCartKey('invalid'), null);
  assert.equal(parseCartKey('0_M'), null);
  assert.equal(parseCartKey('4_%E0%A4%A'), null);
  assert.equal(parseCartKey(`4_${'x'.repeat(81)}`), null);
});

test('normalizes flexible variants and specifications', () => {
  assert.deepEqual(normalizeProductOptions({
    stock: 5,
    variants: [{ label: '128 GB', stock: 2 }],
    specifications: [{ name: 'Brand', value: 'Example' }],
  }), {
    stock: 5,
    variants: [{ label: '128 GB', stock: 2 }],
    specifications: [{ name: 'Brand', value: 'Example' }],
  });
});

test('rejects duplicate variants, invalid stock and incomplete specifications', () => {
  assert.throws(() => normalizeProductOptions({
    stock: 1,
    variants: [{ label: 'Black', stock: 2 }, { label: 'black', stock: 3 }],
    specifications: [],
  }), /unique/);
  assert.throws(() => normalizeProductOptions({
    stock: -1,
    variants: [],
    specifications: [],
  }), /Stock/);
  assert.throws(() => normalizeProductOptions({
    stock: 1,
    variants: [],
    specifications: [{ name: 'Brand', value: '' }],
  }), /specification/);
});
