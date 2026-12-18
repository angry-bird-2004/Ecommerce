const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  buildInventoryAllocations,
  reserveOrderInventory,
  releaseOrderInventory,
} = require('./order-inventory');

const products = [
  { id: 1, name: 'Bottle', stock: 5 },
  { id: 2, name: 'Jacket', variants: [{ label: 'M', stock: 4 }] },
  { id: 3, name: 'Shoes', sizes: [{ size: '42', stock: 3 }] },
  { id: 4, name: 'Legacy product', sizes: ['One size'] },
];

const orderProducts = [
  { productId: 1, name: 'Bottle', quantity: 2 },
  { productId: 2, name: 'Jacket', variant: 'M', quantity: 1 },
  { productId: 3, name: 'Shoes', size: '42', quantity: 2 },
  { productId: 4, name: 'Legacy product', size: 'One size', quantity: 1 },
];

const createProductModel = ({ matchedCount = 1 } = {}) => {
  const updates = [];
  return {
    updates,
    find: () => ({
      select() { return this; },
      session() { return this; },
      lean: async () => products,
    }),
    updateOne: async (filter, update) => {
      updates.push({ filter, update });
      return { matchedCount };
    },
  };
};

test('builds stock allocations only for inventory-tracked product options', () => {
  assert.deepEqual(buildInventoryAllocations(orderProducts, products), [
    { productId: 1, optionType: 'default', option: 'default', quantity: 2, productName: 'Bottle' },
    { productId: 2, optionType: 'variant', option: 'M', quantity: 1, productName: 'Jacket' },
    { productId: 3, optionType: 'size', option: '42', quantity: 2, productName: 'Shoes' },
  ]);
});

test('aggregates repeated quantities for the same product option', () => {
  assert.deepEqual(buildInventoryAllocations([
    { productId: 1, name: 'Bottle', quantity: 1 },
    { productId: 1, name: 'Bottle', quantity: 2 },
  ], products), [
    { productId: 1, optionType: 'default', option: 'default', quantity: 3, productName: 'Bottle' },
  ]);
});

test('reserves stock with conditional updates and leaves untracked products unchanged', async () => {
  const Product = createProductModel();
  const allocations = await reserveOrderInventory(orderProducts, Product);

  assert.equal(allocations.length, 3);
  assert.deepEqual(Product.updates.map(({ update }) => update.$inc), [
    { stock: -2 },
    { 'variants.$.stock': -1 },
    { 'sizes.$.stock': -2 },
  ]);
  assert.deepEqual(Product.updates[0].filter, {
    id: 1,
    available: { $ne: false },
    stock: { $gte: 2 },
  });
  assert.deepEqual(Product.updates[1].filter.variants.$elemMatch, {
    label: 'M',
    stock: { $gte: 1 },
  });
});

test('rejects a stock update when concurrent orders consume the remaining quantity', async () => {
  const Product = createProductModel({ matchedCount: 0 });

  await assert.rejects(
    reserveOrderInventory([orderProducts[0]], Product),
    (error) => error.status === 409 && /Not enough stock for Bottle/.test(error.message)
  );
});

test('restores reserved quantities with conditional option matching', async () => {
  const Product = createProductModel();
  await releaseOrderInventory([
    { productId: 1, optionType: 'default', option: 'default', quantity: 2 },
    { productId: 2, optionType: 'variant', option: 'M', quantity: 1 },
  ], Product);

  assert.deepEqual(Product.updates.map(({ update }) => update.$inc), [
    { stock: 2 },
    { 'variants.$.stock': 1 },
  ]);
  assert.deepEqual(Product.updates[0].filter, { id: 1 });
});
