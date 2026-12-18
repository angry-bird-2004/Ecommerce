const createInventoryError = (message) => Object.assign(new Error(message), { status: 409 });

const getInventoryOption = (item, product) => {
  if (item.variant) {
    const variant = product.variants?.find((entry) => entry.label === item.variant);
    if (!variant) {
      throw createInventoryError(`${item.name} (${item.variant}) is no longer available`);
    }
    return Number.isFinite(variant.stock)
      ? { optionType: 'variant', option: item.variant }
      : null;
  }

  if (item.size) {
    const size = product.sizes?.find((entry) =>
      (typeof entry === 'string' ? entry : entry.size) === item.size
    );
    if (!size) {
      throw createInventoryError(`${item.name} (${item.size}) is no longer available`);
    }
    return typeof size !== 'string' && Number.isFinite(size.stock)
      ? { optionType: 'size', option: item.size }
      : null;
  }

  return Number.isFinite(product.stock)
    ? { optionType: 'default', option: 'default' }
    : null;
};

const buildInventoryAllocations = (orderProducts, products) => {
  const productsById = new Map(products.map((product) => [Number(product.id), product]));
  const allocationsByKey = new Map();

  for (const item of orderProducts) {
    const product = productsById.get(Number(item.productId));
    if (!product || product.available === false) {
      throw createInventoryError(`${item.name} is no longer available`);
    }

    const selectedOption = getInventoryOption(item, product);
    if (!selectedOption) continue;

    const key = `${item.productId}:${selectedOption.optionType}:${selectedOption.option}`;
    const existing = allocationsByKey.get(key);
    if (existing) {
      existing.quantity += item.quantity;
    } else {
      allocationsByKey.set(key, {
        productId: Number(item.productId),
        ...selectedOption,
        quantity: item.quantity,
        productName: item.name,
      });
    }
  }

  return [...allocationsByKey.values()];
};

const getAllocationFilter = (allocation, requireAvailableStock) => {
  const filter = { id: allocation.productId };
  if (requireAvailableStock) filter.available = { $ne: false };
  const optionFilter = requireAvailableStock
    ? { stock: { $gte: allocation.quantity } }
    : {};

  if (allocation.optionType === 'variant') {
    filter.variants = {
      $elemMatch: { label: allocation.option, ...optionFilter },
    };
  } else if (allocation.optionType === 'size') {
    filter.sizes = {
      $elemMatch: { size: allocation.option, ...optionFilter },
    };
  } else if (requireAvailableStock) {
    filter.stock = { $gte: allocation.quantity };
  }

  return filter;
};

const getAllocationStockPath = (allocation) => {
  if (allocation.optionType === 'variant') return 'variants.$.stock';
  if (allocation.optionType === 'size') return 'sizes.$.stock';
  return 'stock';
};

const reserveOrderInventory = async (orderProducts, Product, session) => {
  const productIds = [...new Set(orderProducts.map((item) => Number(item.productId)))];
  let productQuery = Product.find({ id: { $in: productIds } })
    .select('id available stock variants sizes');
  if (session) productQuery = productQuery.session(session);

  const products = await productQuery.lean();
  const allocations = buildInventoryAllocations(orderProducts, products);

  for (const allocation of allocations) {
    const result = await Product.updateOne(
      getAllocationFilter(allocation, true),
      { $inc: { [getAllocationStockPath(allocation)]: -allocation.quantity } },
      session ? { session } : {}
    );
    if (result.matchedCount !== 1) {
      const option = allocation.option === 'default' ? '' : ` (${allocation.option})`;
      throw createInventoryError(`Not enough stock for ${allocation.productName}${option}`);
    }
  }

  return allocations.map(({ productId, optionType, option, quantity }) => ({
    productId,
    optionType,
    option,
    quantity,
  }));
};

const releaseOrderInventory = async (allocations, Product, session) => {
  for (const allocation of allocations || []) {
    const result = await Product.updateOne(
      getAllocationFilter(allocation, false),
      { $inc: { [getAllocationStockPath(allocation)]: allocation.quantity } },
      session ? { session } : {}
    );
    if (result.matchedCount !== 1) {
      continue;
    }
  }
};

module.exports = {
  buildInventoryAllocations,
  reserveOrderInventory,
  releaseOrderInventory,
};
