const { encodeCartKey } = require('./catalog-utils');

const removeCartItem = (cartData, cartKey) => {
  const updatedCart = { ...(cartData || {}) };
  delete updatedCart[cartKey];
  return updatedCart;
};

const decreaseCartItem = (cartData, cartKey) => {
  const updatedCart = { ...(cartData || {}) };

  if (typeof updatedCart[cartKey] === 'number') {
    if (updatedCart[cartKey] > 1) {
      updatedCart[cartKey] -= 1;
    } else {
      delete updatedCart[cartKey];
    }
  }

  return updatedCart;
};

const removePurchasedCartItems = (cartData, products) => {
  const updatedCart = { ...(cartData || {}) };

  for (const product of products || []) {
    const option = product.variant || product.size || 'default';
    const cartKey = encodeCartKey(product.productId, option);
    const quantity = updatedCart[cartKey];
    if (!Number.isInteger(quantity) || quantity <= product.quantity) {
      delete updatedCart[cartKey];
    } else {
      updatedCart[cartKey] = quantity - product.quantity;
    }
  }

  return updatedCart;
};

module.exports = { decreaseCartItem, removeCartItem, removePurchasedCartItems };
