export const LOW_STOCK_THRESHOLD = 5;
export const EXPIRY_ALERT_DAYS = 30;

export const getProductStock = (product) => {
  if (Array.isArray(product.variants) && product.variants.length) {
    return product.variants.reduce((total, variant) => total + Number(variant.stock || 0), 0);
  }

  if (Array.isArray(product.sizes) && product.sizes.length) {
    if (product.sizes.some((size) =>
      !size || typeof size === 'string' || size.stock === null || size.stock === undefined ||
      !Number.isFinite(Number(size.stock))
    )) {
      return null;
    }
    return product.sizes.reduce((total, size) => total + Number(size.stock), 0);
  }

  const stock = Number(product.stock ?? 0);
  return Number.isFinite(stock) ? stock : null;
};

export const hasExpiryAlert = (product, today = new Date()) => {
  if (!product.expiryDate) return false;
  const expiryDate = new Date(`${product.expiryDate}T00:00:00`);
  if (Number.isNaN(expiryDate.getTime())) return false;

  const startOfToday = new Date(today);
  startOfToday.setHours(0, 0, 0, 0);
  const alertLimit = new Date(startOfToday);
  alertLimit.setDate(alertLimit.getDate() + EXPIRY_ALERT_DAYS);
  return expiryDate <= alertLimit;
};
