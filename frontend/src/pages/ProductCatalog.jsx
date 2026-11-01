import React, { useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { FiChevronDown, FiSearch, FiX } from 'react-icons/fi';
import Item from '../Items/item';
import { ShopContext } from '../context/ShopContext';
import { filterAndSortProducts, getProductOptions, getVisibleProducts } from '../utils/catalog';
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
  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [isFiltersExpanded, setIsFiltersExpanded] = useState(() => Boolean(searchParams.get('search')));
  const searchInputRef = useRef(null);
  const filtersRef = useRef(null);
  const sidebarRef = useRef(null);
  const [selectedCategory, setSelectedCategory] = useState(searchParams.get('category') || category || 'all');
  const [selectedSubcategory, setSelectedSubcategory] = useState(searchParams.get('subcategory') || '');
  const [expandedCategory, setExpandedCategory] = useState(searchParams.get('category') || category || '');

  useEffect(() => {
    const activeCategory = searchParams.get('category') || category || 'all';
    setSelectedCategory(activeCategory);
    setSelectedSubcategory(searchParams.get('subcategory') || '');
    if (activeCategory !== 'all') setExpandedCategory(activeCategory);
  }, [category, searchParams]);
  const [selectedOption, setSelectedOption] = useState('');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [sortBy, setSortBy] = useState('featured');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  useEffect(() => {
    const query = searchParams.get('search') || '';
    setSearch(query);
    if (query) setIsFiltersExpanded(true);
  }, [searchParams]);

  useEffect(() => {
    if (isFiltersExpanded) searchInputRef.current?.focus();
  }, [isFiltersExpanded]);

  useEffect(() => {
    if (!isFiltersExpanded) return undefined;

    const handleOutsideClick = (event) => {
      if (!filtersRef.current?.contains(event.target)) {
        setIsFiltersExpanded(false);
      }
    };

    document.addEventListener('pointerdown', handleOutsideClick);
    return () => document.removeEventListener('pointerdown', handleOutsideClick);
  }, [isFiltersExpanded]);

  useEffect(() => {
    if (!expandedCategory) return undefined;

    const handleOutsideClick = (event) => {
      if (!sidebarRef.current?.contains(event.target)) {
        setExpandedCategory('');
      }
    };

    document.addEventListener('pointerdown', handleOutsideClick);
    return () => document.removeEventListener('pointerdown', handleOutsideClick);
  }, [expandedCategory]);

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

  const availableOptions = useMemo(
    () => [...new Set(all_products.flatMap((product) =>
      getProductOptions(product).map((option) => option.label)
    ))].sort((a, b) => a.localeCompare(b)),
    [all_products]
  );

  const filteredProducts = useMemo(() => {
    return filterAndSortProducts(all_products, {
      search,
      minPrice,
      maxPrice,
      category: selectedCategory,
      subcategory: selectedSubcategory,
      option: selectedOption,
      sortBy,
    });
  }, [all_products, maxPrice, minPrice, search, selectedCategory, selectedOption, selectedSubcategory, sortBy]);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [search, selectedCategory, selectedOption, selectedSubcategory, minPrice, maxPrice, sortBy]);

  const clearFilters = () => {
    setSearch('');
    const defaultCategory = category || 'all';
    setSelectedCategory(defaultCategory);
    setSelectedSubcategory('');
    setExpandedCategory(defaultCategory === 'all' ? '' : defaultCategory);
    setSelectedOption('');
    setMinPrice('');
    setMaxPrice('');
    setSortBy('featured');
    setSearchParams(defaultCategory === 'all' ? {} : { category: defaultCategory });
  };

  const chooseCategory = (categorySlug) => {
    setSelectedCategory(categorySlug);
    setSelectedSubcategory('');
    setExpandedCategory(categorySlug);
    const params = new URLSearchParams(searchParams);
    if (categorySlug === 'all') {
      if (category) {
        params.set('category', 'all');
      } else {
        params.delete('category');
      }
      params.delete('subcategory');
    } else {
      params.set('category', categorySlug);
      params.delete('subcategory');
    }
    setSearchParams(params);
  };

  const chooseSubcategory = (categorySlug, subcategorySlug) => {
    setSelectedCategory(categorySlug);
    setSelectedSubcategory(subcategorySlug);
    setExpandedCategory(categorySlug);
    const params = new URLSearchParams(searchParams);
    params.set('category', categorySlug);
    params.set('subcategory', subcategorySlug);
    setSearchParams(params);
  };

  const submitSearch = (event) => {
    event.preventDefault();
    const params = new URLSearchParams(searchParams);
    if (search.trim()) {
      params.set('search', search.trim());
    } else {
      params.delete('search');
    }
    setSearchParams(params);
  };

  return (
    <main className="product-catalog">
      {banner && <img src={banner} alt="" className="shopcategory-banner" />}
      <header className="catalog-heading">
        <p className="catalog-eyebrow">DISCOVER YOUR NEXT FAVORITE</p>
        <h1>
          {selectedCategory !== 'all'
            ? `${categories.find((option) => option.slug === selectedCategory)?.name || formatTaxonomyLabel(selectedCategory)} collection`
            : 'Shop all products'}
        </h1>
      </header>

      <div className="catalog-layout">
        <aside ref={sidebarRef} className="catalog-sidebar">
          <div className="catalog-sidebar-heading">
            <span>Browse</span>
            <h2>Categories</h2>
          </div>
          <nav className="catalog-category-tree" aria-label="Product categories">
            <button
              type="button"
              className={`catalog-category-all${selectedCategory === 'all' ? ' active' : ''}`}
              aria-pressed={selectedCategory === 'all'}
              onClick={() => chooseCategory('all')}
            >
              All products
            </button>
            {categories.map((entry) => {
              const isSelected = selectedCategory === entry.slug;
              const isExpanded = expandedCategory === entry.slug;
              const hasSubcategories = entry.subcategories.length > 0;
              return (
                <div
                  className={`catalog-category-node${isSelected ? ' selected' : ''}${isExpanded ? ' expanded' : ''}`}
                  key={entry.slug}
                >
                  <div className="catalog-category-parent">
                    <button
                      type="button"
                      className="catalog-category-toggle"
                      onClick={() => setExpandedCategory(isExpanded ? '' : entry.slug)}
                      aria-label={`${isExpanded ? 'Collapse' : 'Expand'} ${entry.name} subcategories`}
                      aria-expanded={isExpanded}
                      disabled={!hasSubcategories}
                    >
                      <FiChevronDown aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="catalog-category-select"
                      onClick={() => chooseCategory(entry.slug)}
                      aria-pressed={isSelected && !selectedSubcategory}
                    >
                      <span>{entry.name}</span>
                      <small>{entry.subcategories.length}</small>
                    </button>
                  </div>
                  {isExpanded && (
                    <div className="catalog-subcategory-tree">
                      <button
                        type="button"
                        className={`catalog-subcategory-select${isSelected && !selectedSubcategory ? ' active' : ''}`}
                        onClick={() => chooseCategory(entry.slug)}
                        aria-pressed={isSelected && !selectedSubcategory}
                      >
                        All {entry.name}
                      </button>
                      {entry.subcategories.map((subcategory) => (
                        <button
                          type="button"
                          className={`catalog-subcategory-select${selectedCategory === entry.slug && selectedSubcategory === subcategory.slug ? ' active' : ''}`}
                          key={subcategory.slug}
                          onClick={() => chooseSubcategory(entry.slug, subcategory.slug)}
                          aria-pressed={selectedCategory === entry.slug && selectedSubcategory === subcategory.slug}
                        >
                          {subcategory.name}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
            {categoriesLoading && !categories.length && (
              <p className="catalog-taxonomy-loading">Loading categories…</p>
            )}
          </nav>
          {categoriesError && (
            <div className="catalog-taxonomy-error" role="status">
              <span>{categoriesError}</span>
              <button type="button" onClick={loadCategories}>Retry</button>
            </div>
          )}
        </aside>

        <section className="catalog-main" aria-label="Product results and filters">
          <form
            ref={filtersRef}
            className={`catalog-filters${isFiltersExpanded ? ' expanded' : ''}`}
            onSubmit={submitSearch}
          >
            <div className="catalog-filter-heading">
              {isFiltersExpanded ? (
                <div className="catalog-filter-intro">
                  <h2>Find your next favorite</h2>
                  <p>Search and refine the products below.</p>
                </div>
              ) : (
                <button
                  type="button"
                  className="catalog-filter-toggle"
                  onClick={() => setIsFiltersExpanded(true)}
                  aria-expanded="false"
                  aria-controls="catalog-filter-panel"
                >
                  <FiSearch aria-hidden="true" />
                  <span>Search &amp; filters</span>
                </button>
              )}
              <span className="catalog-filter-count" aria-live="polite">
                {productsLoading ? 'Updating…' : `${filteredProducts.length} results`}
              </span>
            </div>

            <div id="catalog-filter-panel" hidden={!isFiltersExpanded}>
              {isFiltersExpanded && (
                <>
                  <div className="catalog-search-row expanded">
                    <div className="catalog-search">
                      <label className="catalog-search-label" htmlFor="catalog-search-input">
                        Search products
                      </label>
                      <span className="catalog-search-icon" aria-hidden="true"><FiSearch /></span>
                      <input
                        ref={searchInputRef}
                        id="catalog-search-input"
                        type="search"
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Search products by name or category"
                      />
                      {search && (
                        <button
                          type="button"
                          className="catalog-search-clear"
                          onClick={() => setSearch('')}
                          aria-label="Clear search"
                        >
                          <FiX aria-hidden="true" />
                        </button>
                      )}
                    </div>
                    <button type="submit" className="catalog-search-button">Search</button>
                    <button
                      type="button"
                      className="catalog-search-collapse"
                      onClick={() => setIsFiltersExpanded(false)}
                      aria-label="Collapse filters"
                      aria-expanded="true"
                      aria-controls="catalog-filter-panel"
                    >
                      <FiX aria-hidden="true" />
                    </button>
                  </div>

                  <div className="catalog-filter-controls">
                    <label>
                      <span>Product option</span>
                      <select value={selectedOption} onChange={(event) => setSelectedOption(event.target.value)}>
                        <option value="">All options</option>
                        {availableOptions.map((option) => <option key={option} value={option}>{option}</option>)}
                      </select>
                    </label>

                    <fieldset className="catalog-price">
                      <legend>Price range <span>(PKR)</span></legend>
                      <div className="catalog-price-inputs">
                        <input
                          type="number"
                          min="0"
                          value={minPrice}
                          onChange={(event) => setMinPrice(event.target.value)}
                          placeholder="Min"
                          aria-label="Minimum price"
                        />
                        <span aria-hidden="true">to</span>
                        <input
                          type="number"
                          min="0"
                          value={maxPrice}
                          onChange={(event) => setMaxPrice(event.target.value)}
                          placeholder="Max"
                          aria-label="Maximum price"
                        />
                      </div>
                    </fieldset>

                    <label>
                      <span>Sort by</span>
                      <select value={sortBy} onChange={(event) => setSortBy(event.target.value)}>
                        <option value="featured">Featured</option>
                        <option value="newest">Newest</option>
                        <option value="price-low">Price: low to high</option>
                        <option value="price-high">Price: high to low</option>
                        <option value="name">Name</option>
                      </select>
                    </label>

                    <button type="button" className="catalog-clear-button" onClick={clearFilters}>
                      Clear all filters
                    </button>
                  </div>
                </>
              )}
            </div>
          </form>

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
          <p>Try changing your search or filters.</p>
          <button type="button" onClick={clearFilters}>Clear filters</button>
        </div>
          )}
        </section>
      </div>
    </main>
  );
};

export default ProductCatalog;
