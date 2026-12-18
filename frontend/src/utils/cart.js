export const normalizeCart = (cart) => {
  const normalized = {};

  Object.entries(cart || {}).forEach(([key, value]) => {
    if (Number.isInteger(value) && value > 0) {
      normalized[key] = value;
    }
  });

  return normalized;
};

export const makeCartKey = (productId, option = 'default') =>
  `${productId}_${encodeURIComponent(option)}`;

export const parseCartKey = (key) => {
  if (typeof key !== 'string') return null;
  const separator = key.indexOf('_');
  if (separator < 1) return null;

  const productId = Number(key.slice(0, separator));
  let option;
  try {
    option = decodeURIComponent(key.slice(separator + 1));
  } catch {
    return null;
  }

  if (!Number.isInteger(productId) || productId < 1 || !option) return null;
  return { productId, option };
};

export const getCartItemsWithDetails = (cart = {}, products = []) =>
  Object.entries(normalizeCart(cart)).flatMap(([cartKey, quantity]) => {
    const parsedKey = parseCartKey(cartKey);
    if (!parsedKey) return [];

    const product = products.find((entry) => entry.id === parsedKey.productId);
    const price = Number(product?.new_price);

    return [{
      cartKey,
      product,
      productId: parsedKey.productId,
      variant: parsedKey.option,
      variantLabel: parsedKey.option === 'default' ? 'Standard' : parsedKey.option,
      quantity,
      total: Number.isFinite(price) ? price * quantity : 0,
      unavailable: !product,
    }];
  });

export const removeCartItem = (cart, cartKey) => {
  const normalized = normalizeCart(cart);
  delete normalized[cartKey];
  return normalized;
};

export const decreaseCartItem = (cart, cartKey) => {
  const normalized = normalizeCart(cart);

  if (normalized[cartKey] > 1) {
    normalized[cartKey] -= 1;
  } else {
    delete normalized[cartKey];
  }

  return normalized;
};

export const getCartItemCount = (cart = {}) =>
  Object.values(normalizeCart(cart)).reduce((sum, quantity) => sum + quantity, 0);

export const getCartAmount = (cart = {}, products = []) =>
  Object.entries(normalizeCart(cart)).reduce((sum, [key, quantity]) => {
    const parsedKey = parseCartKey(key);
    if (!parsedKey) return sum;
    const product = products.find((entry) => entry.id === parsedKey.productId);
    const price = Number(product?.new_price);
    return Number.isFinite(price) ? sum + price * quantity : sum;
  }, 0);

export const getProductDiscountPercent = (regularPrice, salePrice) => {
  const regular = Number(regularPrice);
  const sale = Number(salePrice);
  if (!Number.isFinite(regular) || !Number.isFinite(sale) || regular <= 0 || regular <= sale) {
    return 0;
  }
  return Math.round((regular - sale) / regular * 10000) / 100;
};

export const calculateCartPricing = (cart = {}, products = [], settings = {}) => {
  const entries = Object.entries(normalizeCart(cart));
  const discountedSubtotal = entries.reduce((sum, [key, quantity]) => {
    const parsedKey = parseCartKey(key);
    const product = parsedKey && products.find((entry) => entry.id === parsedKey.productId);
    const price = Number(product?.new_price);
    return Number.isFinite(price) ? sum + price * quantity : sum;
  }, 0);
  const productDiscount = entries.reduce((sum, [key, quantity]) => {
    const parsedKey = parseCartKey(key);
    const product = parsedKey && products.find((entry) => entry.id === parsedKey.productId);
    const price = Number(product?.new_price);
    const regularPrice = Number(product?.old_price);
    return Number.isFinite(price) && Number.isFinite(regularPrice)
      ? sum + Math.max(0, regularPrice - price) * quantity
      : sum;
  }, 0);
  const subtotal = discountedSubtotal + productDiscount;
  const orderDiscountPercent = Number(settings.orderDiscountPercent ?? 0);
  const configuredShippingFee = Number(settings.shippingFee ?? 0);
  const freeShippingThreshold = Number(settings.freeShippingThreshold ?? 0);
  const orderDiscountAmount = Math.round(discountedSubtotal * orderDiscountPercent) / 100;
  const shippingFee = freeShippingThreshold > 0 && discountedSubtotal >= freeShippingThreshold
    ? 0
    : configuredShippingFee;

  return {
    subtotal: Math.round(subtotal * 100) / 100,
    productDiscount: Math.round(productDiscount * 100) / 100,
    discountedSubtotal: Math.round(discountedSubtotal * 100) / 100,
    orderDiscountPercent,
    orderDiscountAmount: Math.round(orderDiscountAmount * 100) / 100,
    shippingFee,
    totalPrice: Math.round(Math.max(0, discountedSubtotal - orderDiscountAmount + shippingFee) * 100) / 100,
  };
};
