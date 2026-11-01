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

module.exports = { encodeCartKey, normalizeProductOptions, parseCartKey };
