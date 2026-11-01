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
