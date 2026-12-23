const parseCartKey = (key) => {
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

  if (!Number.isInteger(productId) || productId < 1 || !option || option.length > 80) return null;
  return { productId, option };
};

const encodeCartKey = (productId, option) =>
  `${productId}_${encodeURIComponent(option)}`;

const normalizeProductName = (name) => typeof name === 'string'
  ? name.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase()
  : '';

const findSubcategoryByPath = (subcategories, path) => {
  if (typeof path !== 'string' || !path) return null;

  let children = subcategories;
  let match = null;
  for (const slug of path.split('/')) {
    match = children.find((subcategory) => subcategory.slug === slug);
    if (!match) return null;
    children = match.subcategories || [];
  }
  return match;
};

const normalizeProductOptions = ({ variants, specifications, stock }) => {
  if (!Number.isInteger(stock) || stock < 0) {
    throw new Error('Stock must be a non-negative whole number');
  }

  const normalizedVariants = variants.map((variant) => {
    const label = typeof variant?.label === 'string' ? variant.label.trim() : '';
    if (!label || label.length > 80 || !Number.isInteger(variant.stock) || variant.stock < 0) {
      throw new Error('Each option needs a label and non-negative whole-number stock');
    }
    return { label, stock: variant.stock };
  });
  if (normalizedVariants.length > 50) {
    throw new Error('A product can have up to 50 options');
  }
  if (new Set(normalizedVariants.map(({ label }) => label.toLowerCase())).size !== normalizedVariants.length) {
    throw new Error('Option labels must be unique');
  }

  const normalizedSpecifications = specifications.map((specification) => {
    const name = typeof specification?.name === 'string' ? specification.name.trim() : '';
    const value = typeof specification?.value === 'string' ? specification.value.trim() : '';
    if (!name || name.length > 60 || !value || value.length > 300) {
      throw new Error('Each specification needs a name and a value');
    }
    return { name, value };
  });
  if (normalizedSpecifications.length > 30) {
    throw new Error('A product can have up to 30 specifications');
  }

  return {
    stock,
    variants: normalizedVariants,
    specifications: normalizedSpecifications,
  };
};

const normalizeProductVendorCost = (value, fallback = null) => {
  if (value === undefined) return { value: fallback, valid: true };
  if (value === null || value === '') return { value: null, valid: true };
  if ((typeof value !== 'number' && typeof value !== 'string') ||
      (typeof value === 'string' && !value.trim())) {
    return { value: null, valid: false };
  }
  const cost = Number(value);
  return { value: cost, valid: Number.isFinite(cost) && cost >= 0 };
};

const isValidProductExpiryDate = (value) => {
  if (value === undefined || value === null || value === '') return true;
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
};

module.exports = {
  encodeCartKey,
  findSubcategoryByPath,
  isValidProductExpiryDate,
  normalizeProductName,
  normalizeProductOptions,
  normalizeProductVendorCost,
  parseCartKey,
};
