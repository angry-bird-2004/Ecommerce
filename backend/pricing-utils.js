const DEFAULT_STORE_SETTINGS = Object.freeze({
  shippingFee: 0,
  freeShippingThreshold: 0,
  orderDiscountPercent: 0,
});

const roundMoney = (amount) => Math.round((amount + Number.EPSILON) * 100) / 100;

const normalizeStoreSettings = (settings = {}) => {
  if (!settings || typeof settings !== 'object' || Array.isArray(settings)) {
    throw Object.assign(new Error('Store settings must be an object'), { status: 400 });
  }

  const normalized = {};
  for (const key of Object.keys(DEFAULT_STORE_SETTINGS)) {
    const rawValue = settings[key];
    if ((typeof rawValue !== 'number' && typeof rawValue !== 'string') ||
        (typeof rawValue === 'string' && rawValue.trim() === '')) {
      throw Object.assign(new Error(`Enter a valid ${key}`), { status: 400 });
    }
    const value = Number(rawValue);
    if (!Number.isFinite(value) || value < 0 ||
        (key === 'orderDiscountPercent' && value > 100)) {
      throw Object.assign(new Error(`Enter a valid ${key}`), { status: 400 });
    }
    normalized[key] = value;
  }
  return normalized;
};

const calculateOrderPricing = (products, settings = DEFAULT_STORE_SETTINGS) => {
  const normalizedSettings = normalizeStoreSettings({
    ...DEFAULT_STORE_SETTINGS,
    ...settings,
  });
  const subtotal = roundMoney(products.reduce(
    (total, product) => total + Number(product.regularPrice ?? product.price) * product.quantity,
    0
  ));
  const productDiscount = roundMoney(products.reduce(
    (total, product) => total + Math.max(0, Number(product.regularPrice ?? product.price) - Number(product.price)) *
      product.quantity,
    0
  ));
  const discountedSubtotal = roundMoney(subtotal - productDiscount);
  const orderDiscountAmount = roundMoney(discountedSubtotal * normalizedSettings.orderDiscountPercent / 100);
  const shippingFee = normalizedSettings.freeShippingThreshold > 0 &&
    discountedSubtotal >= normalizedSettings.freeShippingThreshold
    ? 0
    : normalizedSettings.shippingFee;
  const totalPrice = roundMoney(Math.max(0, discountedSubtotal - orderDiscountAmount + shippingFee));

  return {
    subtotal,
    productDiscount,
    discountedSubtotal,
    orderDiscountPercent: normalizedSettings.orderDiscountPercent,
    orderDiscountAmount,
    shippingFee,
    totalPrice,
  };
};

module.exports = {
  DEFAULT_STORE_SETTINGS,
  calculateOrderPricing,
  normalizeStoreSettings,
};
