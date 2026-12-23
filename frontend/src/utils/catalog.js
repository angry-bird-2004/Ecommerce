export const DEFAULT_SIZES = ['S', 'M', 'L', 'XL', 'XXL'];

export const formatTaxonomyLabel = (value) => value
  .split('-')
  .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
  .join(' ');

export const buildProductCategories = (managedCategories = [], products = []) => {
  const normalizeSubcategories = (subcategories = [], parentPath = '') => subcategories.map((entry) => {
    const path = entry.path || [parentPath, entry.slug].filter(Boolean).join('/');
    return {
      slug: entry.slug,
      name: entry.name,
      path,
      subcategories: normalizeSubcategories(entry.subcategories || [], path),
    };
  });
  const categoryMap = new Map(managedCategories.map((entry) => [
    entry.slug,
    {
      slug: entry.slug,
      name: entry.name,
      subcategories: normalizeSubcategories(entry.subcategories || []),
    },
  ]));

  const ensureSubcategoryPath = (subcategories, segments, names, parentPath = '') => {
    const [slug, ...remaining] = segments;
    if (!slug) return;
    let subcategory = subcategories.find((entry) => entry.slug === slug);
    if (!subcategory) {
      const path = [parentPath, slug].filter(Boolean).join('/');
      subcategory = {
        slug,
        name: names[0] || formatTaxonomyLabel(slug),
        path,
        subcategories: [],
      };
      subcategories.push(subcategory);
    }
    ensureSubcategoryPath(
      subcategory.subcategories,
      remaining,
      names.slice(1),
      subcategory.path
    );
  };

  products.forEach((product) => {
    if (!product.category) return;

    if (!categoryMap.has(product.category)) {
      categoryMap.set(product.category, {
        slug: product.category,
        name: product.category_name || formatTaxonomyLabel(product.category),
        subcategories: [],
      });
    }

    if (product.subcategory) {
      const names = (product.subcategory_name || '').split(' / ');
      ensureSubcategoryPath(
        categoryMap.get(product.category).subcategories,
        product.subcategory.split('/'),
        names
      );
    }
  });

  const sortSubcategories = (subcategories) => subcategories
    .map((entry) => ({
      ...entry,
      subcategories: sortSubcategories(entry.subcategories || []),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));

  return [...categoryMap.values()]
    .map((entry) => ({
      ...entry,
      subcategories: sortSubcategories(entry.subcategories),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
};

export const getProductOptions = (product) => {
  if (Array.isArray(product.variants) && product.variants.length) {
    return product.variants
      .filter((variant) => variant.stock > 0)
      .map((variant) => ({ label: variant.label, stock: variant.stock, type: 'variant' }));
  }

  if (Array.isArray(product.sizes) && product.sizes.length) {
    return product.sizes
      .filter((entry) => typeof entry === 'string' || entry.stock > 0)
      .map((entry) => ({
        label: typeof entry === 'string' ? entry : entry.size,
        stock: typeof entry === 'string' ? undefined : entry.stock,
        type: 'size',
      }));
  }

  return [];
};

export const filterAndSortProducts = (products, filters) => {
  const normalizedSearch = filters.search.trim().toLowerCase();
  const minimum = filters.minPrice === '' ? 0 : Number(filters.minPrice);
  const maximum = filters.maxPrice === '' ? Number.POSITIVE_INFINITY : Number(filters.maxPrice);

  const filtered = products.filter((product) => {
    const matchesSearch =
      !normalizedSearch ||
      `${product.name || ''} ${product.description || ''} ${product.category_name || ''} ${product.category || ''} ${product.subcategory_name || ''} ${product.subcategory || ''} ${(product.specifications || []).map(({ name, value }) => `${name} ${value}`).join(' ')}`
        .toLowerCase()
        .includes(normalizedSearch);
    const matchesCategory = filters.category === 'all' || product.category === filters.category;
    const matchesSubcategory = !filters.subcategory ||
      product.subcategory === filters.subcategory ||
      product.subcategory?.startsWith(`${filters.subcategory}/`);
    const price = Number(product.new_price);
    const matchesPrice = Number.isFinite(price) && price >= minimum && price <= maximum;
    const optionFilter = filters.option ?? filters.size ?? '';
    const matchesOption = !optionFilter || getProductOptions(product).some((option) => option.label === optionFilter);

    return product.available !== false && matchesSearch && matchesCategory &&
      matchesSubcategory && matchesPrice && matchesOption;
  });

  if (filters.sortBy === 'price-low') {
    filtered.sort((a, b) => Number(a.new_price) - Number(b.new_price));
  } else if (filters.sortBy === 'price-high') {
    filtered.sort((a, b) => Number(b.new_price) - Number(a.new_price));
  } else if (filters.sortBy === 'name') {
    filtered.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  } else if (filters.sortBy === 'newest') {
    filtered.sort((a, b) => Number(b.id) - Number(a.id));
  }

  return filtered;
};

export const getVisibleProducts = (products, count) => products.slice(0, count);
