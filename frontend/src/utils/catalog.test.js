import {
  buildProductCategories,
  filterAndSortProducts,
  getProductOptions,
  getVisibleProducts,
} from './catalog';

const products = [
  { id: 1, name: 'Linen Shirt', category: 'men', subcategory: 'shirts', new_price: 1500, sizes: [{ size: 'M', stock: 3 }] },
  { id: 2, name: 'Summer Dress', category: 'women', subcategory: 'dresses', new_price: 3000, sizes: [{ size: 'S', stock: 2 }] },
  { id: 3, name: 'Sold out shirt', category: 'men', new_price: 900, sizes: [{ size: 'M', stock: 0 }] },
];

const defaultFilters = {
  search: '',
  minPrice: '',
  maxPrice: '',
  category: 'all',
  size: '',
  sortBy: 'featured',
};

test('filters by category, size, and an inclusive price range', () => {
  const result = filterAndSortProducts(products, {
    ...defaultFilters,
    category: 'men',
    size: 'M',
    minPrice: '1000',
    maxPrice: '1500',
  });

  expect(result.map((product) => product.name)).toEqual(['Linen Shirt']);
});

test('search is case-insensitive and price sorting is numeric', () => {
  const result = filterAndSortProducts(products, {
    ...defaultFilters,
    search: 'SHIRT',
    sortBy: 'price-low',
  });

  expect(result.map((product) => product.name)).toEqual(['Sold out shirt', 'Linen Shirt']);
});

test('filters and searches by subcategory', () => {
  const filtered = filterAndSortProducts(products, {
    ...defaultFilters,
    subcategory: 'shirts',
  });
  const searched = filterAndSortProducts(products, {
    ...defaultFilters,
    search: 'dresses',
  });

  expect(filtered.map((product) => product.id)).toEqual([1]);
  expect(searched.map((product) => product.id)).toEqual([2]);
});

test('size filters exclude products with no stock and pagination slices results', () => {
  const inStock = filterAndSortProducts(products, { ...defaultFilters, size: 'M' });

  expect(inStock.map((product) => product.id)).toEqual([1]);
  expect(getVisibleProducts(products, 2)).toHaveLength(2);
});

test('supports arbitrary option labels and searches product specifications', () => {
  const phone = {
    id: 4,
    name: 'Smartphone',
    category: 'phones',
    new_price: 50000,
    variants: [{ label: '128 GB / Blue', stock: 3 }, { label: '256 GB / Black', stock: 0 }],
    specifications: [{ name: 'Brand', value: 'Example' }],
  };
  expect(getProductOptions(phone).map(({ label }) => label)).toEqual(['128 GB / Blue']);
  expect(filterAndSortProducts([phone], {
    ...defaultFilters,
    search: 'example',
  })).toEqual([phone]);
  expect(filterAndSortProducts([phone], {
    ...defaultFilters,
    option: '128 GB / Blue',
  })).toEqual([phone]);
  expect(filterAndSortProducts([phone], {
    ...defaultFilters,
    option: '256 GB / Black',
  })).toEqual([]);
});

test('builds one sorted category tree from managed categories and products', () => {
  const categories = buildProductCategories(
    [{ slug: 'clothing', name: 'Clothing', subcategories: [{ slug: 'tops', name: 'Tops' }] }],
    [
      { category: 'clothing', subcategory: 'tops' },
      { category: 'home-decor', subcategory: 'candles' },
    ]
  );

  expect(categories).toEqual([
    {
      slug: 'clothing',
      name: 'Clothing',
      subcategories: [{ slug: 'tops', name: 'Tops', path: 'tops', subcategories: [] }],
    },
    {
      slug: 'home-decor',
      name: 'Home Decor',
      subcategories: [{ slug: 'candles', name: 'Candles', path: 'candles', subcategories: [] }],
    },
  ]);
});

test('preserves nested category trees and includes descendant products in parent filters', () => {
  const categories = buildProductCategories(
    [{
      slug: 'clothing',
      name: 'Clothing',
      subcategories: [{
        slug: 'tops',
        name: 'Tops',
        path: 'tops',
        subcategories: [{
          slug: 'shirts',
          name: 'Shirts',
          path: 'tops/shirts',
          subcategories: [],
        }],
      }],
    }],
    [{ id: 5, category: 'clothing', subcategory: 'tops/shirts' }]
  );
  const results = filterAndSortProducts(
    [
      { id: 5, category: 'clothing', subcategory: 'tops/shirts', new_price: 10 },
      { id: 6, category: 'clothing', subcategory: 'jackets', new_price: 10 },
    ],
    { ...defaultFilters, category: 'clothing', subcategory: 'tops' }
  );

  expect(categories[0].subcategories[0].subcategories[0].path).toBe('tops/shirts');
  expect(results.map((product) => product.id)).toEqual([5]);
});
