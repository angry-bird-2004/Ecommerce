const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  encodeCartKey,
  findSubcategoryByPath,
  isValidProductExpiryDate,
  normalizeProductName,
  normalizeProductOptions,
  normalizeProductVendorCost,
  parseCartKey,
} = require('./catalog-utils');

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

test('normalizes optional vendor cost and preserves existing cost when omitted', () => {
  assert.deepEqual(normalizeProductVendorCost('12.50'), { value: 12.5, valid: true });
  assert.deepEqual(normalizeProductVendorCost(''), { value: null, valid: true });
  assert.deepEqual(normalizeProductVendorCost(undefined, 8), { value: 8, valid: true });
  assert.equal(normalizeProductVendorCost(-1).valid, false);
  assert.equal(normalizeProductVendorCost('not a price').valid, false);
});

test('accepts empty or real calendar expiry dates and rejects invalid dates', () => {
  assert.equal(isValidProductExpiryDate(''), true);
  assert.equal(isValidProductExpiryDate('2028-02-29'), true);
  assert.equal(isValidProductExpiryDate('2027-02-29'), false);
  assert.equal(isValidProductExpiryDate('2026-13-01'), false);
  assert.equal(isValidProductExpiryDate('18-12-2026'), false);
});

test('normalizes product names for reliable duplicate matching', () => {
  assert.equal(normalizeProductName('  Blue   Shirt '), 'blue shirt');
  assert.equal(normalizeProductName('ＡＢＣ'), 'abc');
  assert.equal(normalizeProductName(''), '');
  assert.equal(normalizeProductName(null), '');
});

test('resolves both legacy and nested subcategory paths', () => {
  const subcategories = [{
    slug: 'clothing',
    subcategories: [{ slug: 'shirts', subcategories: [{ slug: 'linen' }] }],
  }];

  assert.equal(findSubcategoryByPath(subcategories, 'clothing').slug, 'clothing');
  assert.equal(findSubcategoryByPath(subcategories, 'clothing/shirts/linen').slug, 'linen');
  assert.equal(findSubcategoryByPath(subcategories, 'clothing/linen'), null);
});
