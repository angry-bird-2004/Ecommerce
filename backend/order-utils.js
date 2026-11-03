const { parseCartKey } = require('./catalog-utils');

const createError = (message, status) => Object.assign(new Error(message), { status });

const buildOrderSnapshot = (cartData, products) => {
  const items = [];

  for (const [key, quantity] of Object.entries(cartData || {})) {
    if (quantity === 0) continue;

    const parsedKey = parseCartKey(key);
    if (!parsedKey || !Number.isInteger(quantity) || quantity < 1) {
      throw createError('Your cart contains an invalid item or quantity', 400);
    }

    items.push({ ...parsedKey, quantity });
  }

  if (items.length === 0) {
    throw createError('Your cart is empty', 400);
  }

  const productsById = new Map(products.map((product) => [Number(product.id), product]));
  const distinctProductIds = new Set(items.map((item) => item.productId));
  if ([...distinctProductIds].some((id) => !productsById.has(id))) {
    throw createError('A product in your cart is no longer available. Update your cart and try again.', 409);
  }

  const orderProducts = items.map((item) => {
    const product = productsById.get(item.productId);
    if (!product || product.available === false) {
      throw createError(`Product ${item.productId} is no longer available`, 409);
    }
    if (product.purchaseMode === 'inquiry') {
      throw createError(`${product.name} requires an inquiry and cannot be checked out directly`, 409);
    }

    let orderOption = {};
    if (Array.isArray(product.variants) && product.variants.length > 0) {
      const variant = product.variants.find((entry) => entry.label === item.option);
      if (!variant || (Number.isFinite(variant.stock) && variant.stock < item.quantity)) {
        throw createError(`Not enough stock for ${product.name} (${item.option})`, 409);
      }
      orderOption = { variant: item.option };
    } else if (Array.isArray(product.sizes) && product.sizes.length > 0) {
      const size = product.sizes.find((entry) =>
        (typeof entry === 'string' ? entry : entry.size) === item.option
      );
      if (!size || (typeof size !== 'string' && Number.isFinite(size.stock) && size.stock < item.quantity)) {
        throw createError(`Not enough stock for ${product.name} in size ${item.option}`, 409);
      }
      orderOption = { size: item.option };
    } else if (item.option !== 'default' ||
      (Number.isFinite(product.stock) && product.stock < item.quantity)) {
      throw createError(`Not enough stock for ${product.name}`, 409);
    }

    const price = Number(product.new_price);
    if (!Number.isFinite(price) || price < 0) {
      throw createError(`Invalid price for ${product.name}`, 409);
    }
    const regularPrice = product.old_price === undefined || product.old_price === null
      ? price
      : Number(product.old_price);
    if (!Number.isFinite(regularPrice) || regularPrice < price) {
      throw createError(`Invalid compare-at price for ${product.name}`, 409);
    }

    return {
      productId: product.id,
      name: product.name,
      price,
      regularPrice,
      discountPercent: regularPrice > 0
        ? Math.round((regularPrice - price) / regularPrice * 10000) / 100
        : 0,
      productDiscount: Math.round((regularPrice - price) * item.quantity * 100) / 100,
      quantity: item.quantity,
      image: product.image,
      ...orderOption,
    };
  });

  return {
    products: orderProducts,
    totalPrice: orderProducts.reduce((total, item) => total + item.price * item.quantity, 0),
  };
};

module.exports = { buildOrderSnapshot };
