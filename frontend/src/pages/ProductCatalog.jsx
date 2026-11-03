import React, { useContext, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import Item from '../Items/item';
import { ShopContext } from '../context/ShopContext';
import { filterAndSortProducts, getVisibleProducts } from '../utils/catalog';
import './Css/productcatalog.css';

const PAGE_SIZE = 12;
const formatTaxonomyLabel = (value) => value
  .split('-')
  .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
  .join(' ');

const ProductCatalog = ({ banner, category }) => {
  const {
    all_products,
    productsError,
    productsLoading,
    loadProducts,
    categories: managedCategories,
    categoriesLoading,
    categoriesError,
    loadCategories,
  } = useContext(ShopContext);
  const [searchParams, setSearchParams] = useSearchParams();
  const search = searchParams.get('search') || '';
  const selectedCategory = searchParams.get('category') || category || 'all';
  const selectedSubcategory = searchParams.get('subcategory') || '';
  const minPrice = searchParams.get('minPrice') || '';
  const maxPrice = searchParams.get('maxPrice') || '';
  const sortBy = searchParams.get('sortBy') || 'featured';
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const categories = useMemo(() => {
    const categoryMap = new Map(managedCategories.map((entry) => [
      entry.slug,
      {
        slug: entry.slug,
        name: entry.name,
        subcategories: new Map(
          (entry.subcategories || []).map((subcategory) => [
            subcategory.slug,
            { slug: subcategory.slug, name: subcategory.name },
          ])
        ),
      },
    ]));
    all_products.forEach((product) => {
      if (product.category) {
        if (!categoryMap.has(product.category)) {
          categoryMap.set(product.category, {
            slug: product.category,
            name: product.category_name || formatTaxonomyLabel(product.category),
            subcategories: new Map(),
          });
        }
        if (product.subcategory) {
          const parent = categoryMap.get(product.category);
          if (!parent.subcategories.has(product.subcategory)) {
            parent.subcategories.set(product.subcategory, {
              slug: product.subcategory,
              name: product.subcategory_name || formatTaxonomyLabel(product.subcategory),
            });
          }
        }
      }
    });
    return [...categoryMap.values()]
      .map((entry) => ({
        ...entry,
        subcategories: [...entry.subcategories.values()].sort((a, b) => a.name.localeCompare(b.name)),
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [all_products, managedCategories]);
  const selectedCategoryInfo = categories.find((entry) => entry.slug === selectedCategory);

  const chooseCategory = (nextCategory) => {
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      if (nextCategory === 'all') {
        next.delete('category');
      } else {
        next.set('category', nextCategory);
      }
      next.delete('subcategory');
      return next;
    });
  };

  const chooseSubcategory = (categorySlug, subcategorySlug) => {
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      if (categorySlug === 'all') {
        next.delete('category');
      } else {
        next.set('category', categorySlug);
      }
      if (subcategorySlug) {
        next.set('subcategory', subcategorySlug);
      } else {
        next.delete('subcategory');
      }
      return next;
    });
  };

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
        <p className="catalog-eyebrow">DISCOVER YOUR NEXT FAVORITE</p>
        <h1>
          {selectedCategory !== 'all'
            ? `${selectedCategoryInfo?.name || formatTaxonomyLabel(selectedCategory)} collection`
            : 'Shop all products'}
        </h1>
      </header>
      <div className="catalog-category-picker">
        <label>
          <span>Category</span>
          <select
            value={selectedCategory}
            onChange={(event) => chooseCategory(event.target.value)}
          >
            <option value="all">All products</option>
            {categories.map((entry) => (
              <option key={entry.slug} value={entry.slug}>{entry.name}</option>
            ))}
          </select>
        </label>
        {selectedCategoryInfo?.subcategories.length > 0 && (
          <label>
            <span>Subcategory</span>
            <select
              value={selectedSubcategory}
              onChange={(event) => chooseSubcategory(selectedCategory, event.target.value)}
            >
              <option value="">All {selectedCategoryInfo.name}</option>
              {selectedCategoryInfo.subcategories.map((subcategory) => (
                <option key={subcategory.slug} value={subcategory.slug}>{subcategory.name}</option>
              ))}
            </select>
          </label>
        )}
      </div>
      {categoriesLoading && !categories.length && (
        <p className="catalog-taxonomy-loading" role="status">Loading categories…</p>
      )}
      {categoriesError && (
        <div className="catalog-taxonomy-error" role="status">
          <span>{categoriesError}</span>
          <button type="button" onClick={loadCategories}>Retry</button>
        </div>
      )}

      <div className="catalog-layout">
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
          <div className="catalog-grid">
            {getVisibleProducts(filteredProducts, visibleCount).map((product) => (
              <Item
                key={product.id}
                id={product.id}
                name={product.name}
                image={product.image}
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
          <p>Try adjusting your search or filters from the search menu in the navigation bar.</p>
        </div>
          )}
        </section>
      </div>
    </main>
  );
};

export default ProductCatalog;
