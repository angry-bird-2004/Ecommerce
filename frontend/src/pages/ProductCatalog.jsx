import React, { useContext, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import Item from '../Items/item';
import { ShopContext } from '../context/ShopContext';
import {
  buildProductCategories,
  filterAndSortProducts,
  formatTaxonomyLabel,
  getVisibleProducts,
} from '../utils/catalog';
import './Css/productcatalog.css';

const PAGE_SIZE = 12;

const ProductCatalog = ({ banner, category }) => {
  const {
    all_products,
    productsError,
    productsLoading,
    loadProducts,
    categories: managedCategories,
  } = useContext(ShopContext);
  const [searchParams, setSearchParams] = useSearchParams();
  const search = searchParams.get('search') || '';
  const selectedCategory = searchParams.get('category') || category || 'all';
  const selectedSubcategory = searchParams.get('subcategory') || '';
  const minPrice = searchParams.get('minPrice') || '';
  const maxPrice = searchParams.get('maxPrice') || '';
  const sortBy = searchParams.get('sortBy') || 'featured';
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const categories = useMemo(
    () => buildProductCategories(managedCategories, all_products),
    [all_products, managedCategories]
  );
  const selectedCategoryInfo = categories.find((entry) => entry.slug === selectedCategory);

  const updateQueryParam = (key, value) => {
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      if (value) {
        next.set(key, value);
      } else {
        next.delete(key);
      }
      return next;
    });
  };

  const clearCatalogFilters = () => setSearchParams(new URLSearchParams());

  const filteredProducts = useMemo(() => {
    return filterAndSortProducts(all_products, {
      search,
      minPrice,
      maxPrice,
      category: selectedCategory,
      subcategory: selectedSubcategory,
      sortBy,
    });
  }, [all_products, maxPrice, minPrice, search, selectedCategory, selectedSubcategory, sortBy]);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [search, selectedCategory, selectedSubcategory, minPrice, maxPrice, sortBy]);

  return (
    <main className="product-catalog">
      {banner && <img src={banner} alt="" className="shopcategory-banner" />}
      <header className="catalog-heading">
        <p className="catalog-eyebrow">THE MATRIX EDIT / {selectedCategory === 'all' ? '01' : '02'}</p>
        <h1>
          {selectedCategory !== 'all'
            ? `${selectedCategoryInfo?.name || formatTaxonomyLabel(selectedCategory)} collection`
            : 'Shop all products'}
        </h1>
        <p className="catalog-subtitle">A good find is closer than you think.</p>
      </header>
      <section className="catalog-main" aria-label="Product results">
          {productsError && (
            <div className="catalog-message catalog-warning" role="status">
              <p>{productsError}</p>
              <button type="button" onClick={loadProducts}>Retry live catalog</button>
            </div>
          )}

          {productsLoading ? (
            <div className="catalog-grid" aria-label="Loading products">
              {Array.from({ length: 8 }, (_, index) => (
                <div className="product-skeleton" key={index}>
                  <div className="skeleton-image" />
                  <div className="skeleton-line" />
                  <div className="skeleton-line skeleton-price" />
                </div>
              ))}
            </div>
          ) : filteredProducts.length ? (
            <>
              <div className="catalog-results-bar">
                <p className="catalog-results" aria-live="polite">
                  <strong>{filteredProducts.length}</strong> {filteredProducts.length === 1 ? 'find' : 'finds'} to explore
                </p>
                <label className="catalog-sort">
                  <span>Sort by</span>
                  <select
                    value={sortBy}
                    onChange={(event) => updateQueryParam('sortBy', event.target.value === 'featured' ? '' : event.target.value)}
                  >
                    <option value="featured">Featured</option>
                    <option value="newest">Newest</option>
                    <option value="price-low">Price: low to high</option>
                    <option value="price-high">Price: high to low</option>
                    <option value="name">Name</option>
                  </select>
                </label>
              </div>
              <div className="catalog-grid">
                {getVisibleProducts(filteredProducts, visibleCount).map((product) => (
                  <Item
                    key={product.id}
                    id={product.id}
                    name={product.name}
                    image={product.image}
                    modelUrl={product.modelUrl}
                    new_price={product.new_price}
                    old_price={product.old_price}
                  />
                ))}
              </div>
              {visibleCount < filteredProducts.length && (
                <button
                  type="button"
                  className="catalog-more-button"
                  onClick={() => setVisibleCount((count) => count + PAGE_SIZE)}
                >
                  Load more products
                </button>
              )}
            </>
          ) : (
            <div className="catalog-message">
              <h2>No matching products</h2>
              <p>Try a different search or browse another collection.</p>
              <button type="button" onClick={clearCatalogFilters}>Browse all products</button>
            </div>
          )}
      </section>
    </main>
  );
};

export default ProductCatalog;
