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

module.exports = { decreaseCartItem, removeCartItem };
