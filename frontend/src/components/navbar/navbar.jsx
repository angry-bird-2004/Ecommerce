import React, { useContext, useEffect, useMemo, useRef, useState } from 'react';
import './navbar.css';
import logo from '../Frontend_Assets/logo.png';
import cart_icon from '../Frontend_Assets/cart_icon.png';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { ShopContext } from '../../context/ShopContext';
import { FiMenu, FiSearch, FiX } from 'react-icons/fi';
import { filterAndSortProducts } from '../../utils/catalog';

const formatTaxonomyLabel = (value) => value
  .split('-')
  .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
  .join(' ');

const Navbar = () => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();
  const [filters, setFilters] = useState(() => ({
    search: searchParams.get('search') || '',
    category: searchParams.get('category') || 'all',
    subcategory: searchParams.get('subcategory') || '',
    minPrice: searchParams.get('minPrice') || '',
    maxPrice: searchParams.get('maxPrice') || '',
    sortBy: searchParams.get('sortBy') || 'featured',
  }));
  const headerRef = useRef(null);
  const menuRef = useRef(null);
  const {
    all_products: allProducts,
    categories: managedCategories,
    categoriesError,
    categoriesLoading,
    getTotalCartItems,
    loadCategories,
  } = useContext(ShopContext);
  const location = useLocation();
  const navigate = useNavigate();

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
    allProducts.forEach((product) => {
      if (!product.category) return;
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
    });
    return [...categoryMap.values()]
      .map((entry) => ({
        ...entry,
        subcategories: [...entry.subcategories.values()].sort((a, b) => a.name.localeCompare(b.name)),
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [allProducts, managedCategories]);

  const selectedCategory = categories.find((entry) => entry.slug === filters.category);
  const matchingProducts = useMemo(() => filterAndSortProducts(allProducts, {
    ...filters,
    category: filters.category,
  }), [allProducts, filters]);

  const closeMenu = () => {
    setMenuOpen(false);
    setSearchOpen(false);
  };

  useEffect(() => {
    if (!menuOpen && !searchOpen) return undefined;

    const handleOutsideClick = (event) => {
      if (!headerRef.current?.contains(event.target)) {
        setMenuOpen(false);
        setSearchOpen(false);
      }
    };
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
        setSearchOpen(false);
      }
    };

    document.addEventListener('pointerdown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen, searchOpen]);

  useEffect(() => {
    setFilters({
      search: searchParams.get('search') || '',
      category: searchParams.get('category') || 'all',
      subcategory: searchParams.get('subcategory') || '',
      minPrice: searchParams.get('minPrice') || '',
      maxPrice: searchParams.get('maxPrice') || '',
      sortBy: searchParams.get('sortBy') || 'featured',
    });
  }, [searchParams]);

  const updateFilter = (key, value) => {
    setFilters((current) => ({
      ...current,
      [key]: value,
      ...(key === 'category' ? { subcategory: '' } : {}),
    }));
  };

  const submitFilters = (event) => {
    event.preventDefault();
    const params = new URLSearchParams(searchParams);
    const appliedFilters = {
      ...filters,
      search: filters.search.trim(),
    };
    Object.entries(appliedFilters).forEach(([key, value]) => {
      if (!value || (key === 'category' && value === 'all') ||
          (key === 'sortBy' && value === 'featured')) {
        params.delete(key);
      } else {
        params.set(key, value);
      }
    });
    if (location.pathname !== '/shop') {
      navigate({ pathname: '/shop', search: params.toString() ? `?${params}` : '' });
    } else {
      setSearchParams(params);
    }
    setSearchOpen(false);
    setMenuOpen(false);
  };

  const clearFilters = () => {
    setFilters({
      search: '',
      category: 'all',
      subcategory: '',
      minPrice: '',
      maxPrice: '',
      sortBy: 'featured',
    });
    const params = new URLSearchParams(searchParams);
    ['search', 'category', 'subcategory', 'minPrice', 'maxPrice', 'sortBy'].forEach((key) => params.delete(key));
    if (location.pathname !== '/shop') {
      navigate({ pathname: '/shop', search: params.toString() ? `?${params}` : '' });
    } else {
      setSearchParams(params);
    }
  };

  const activeMenu = location.pathname === '/' || location.pathname === '/shop'
    ? 'shop'
    : location.pathname.slice(1).split('/')[0];
    
  const navLinks = [
    ['shop', 'Shop', '/shop'],
    ['myorders', 'My Orders', '/myorders'],
    ['settings', 'Settings', '/settings'],
  ];

  return (
    <header className="navbar-modern">
      <div className="navbar-container" ref={headerRef}>
        
        {/* Brand Logo */}
        <Link to="/" className="nav-logo" onClick={closeMenu} aria-label="Shopper home">
          <img src={logo} alt="Shopper Logo" />
          <span>Shopper</span>
        </Link>

        {/* Mobile Dropdown Button */}
        <button
          type="button"
          className={`nav-dropdown-btn ${menuOpen ? ' open' : ''}`}
          aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={menuOpen}
          onClick={() => {
            setSearchOpen(false);
            setMenuOpen((open) => !open);
          }}
        >
          {menuOpen ? <FiX size={21} aria-hidden="true" /> : <FiMenu size={21} aria-hidden="true" />}
        </button>

        {/* Navigation Links */}
        <nav
          ref={menuRef}
          className={`nav-menu ${menuOpen ? ' nav-menu-visible' : ''}`}
          aria-label="Main navigation"
        >
          {navLinks.map(([id, label, href]) => (
            <Link
              key={id}
              className={activeMenu === id ? 'nav-link active' : 'nav-link'}
              to={href}
              onClick={closeMenu}
            >
              {label}
            </Link>
          ))}
          {!localStorage.getItem('auth-token') && (
            <Link className="nav-link nav-mobile-login" to="/login" onClick={closeMenu}>Login</Link>
          )}
        </nav>

        {/* Right Action Elements */}
        <div className="nav-actions">
          <button
            type="button"
            className={`nav-search-toggle${searchOpen ? ' open' : ''}`}
            aria-label={searchOpen ? 'Close product search' : 'Open product search'}
            aria-expanded={searchOpen}
            aria-controls="navbar-search-panel"
            onClick={() => {
              setMenuOpen(false);
              setSearchOpen((open) => !open);
            }}
          >
            {searchOpen ? <FiX aria-hidden="true" /> : <FiSearch aria-hidden="true" />}
          </button>
          {!localStorage.getItem('auth-token') && (
            <Link className="nav-login-button" to="/login" onClick={closeMenu}>Login</Link>
          )}

          <Link className="nav-cart-link" to="/cart" aria-label={`Cart, ${getTotalCartItems()} items`}>
            <img src={cart_icon} alt="Cart" />
            <span className="nav-cart-count">{getTotalCartItems()}</span>
          </Link>
        </div>

        <form
          id="navbar-search-panel"
          className={`nav-search-panel${searchOpen ? ' nav-search-panel-visible' : ''}`}
          role="search"
          onSubmit={submitFilters}
          aria-label="Search and filter products"
          hidden={!searchOpen}
        >
          <label htmlFor="navbar-search-input">Search products</label>
          <div className="nav-search-field">
            <FiSearch aria-hidden="true" />
            <input
              id="navbar-search-input"
              type="search"
              value={filters.search}
              onChange={(event) => updateFilter('search', event.target.value)}
              placeholder="Search products"
            />
          </div>
          <div className="nav-search-filters">
            <label>
              <span>Category</span>
              <select value={filters.category} onChange={(event) => updateFilter('category', event.target.value)}>
                <option value="all">All products</option>
                {categories.map((entry) => (
                  <option key={entry.slug} value={entry.slug}>{entry.name}</option>
                ))}
              </select>
            </label>
            {selectedCategory?.subcategories.length > 0 && (
              <label>
                <span>Subcategory</span>
                <select
                  value={filters.subcategory}
                  onChange={(event) => updateFilter('subcategory', event.target.value)}
                >
                  <option value="">All {selectedCategory.name}</option>
                  {selectedCategory.subcategories.map((entry) => (
                    <option key={entry.slug} value={entry.slug}>{entry.name}</option>
                  ))}
                </select>
              </label>
            )}
            <fieldset>
              <legend>Price range <span>(PKR)</span></legend>
              <div className="nav-search-price">
                <input
                  aria-label="Minimum price"
                  type="number"
                  min="0"
                  value={filters.minPrice}
                  onChange={(event) => updateFilter('minPrice', event.target.value)}
                  placeholder="Min"
                />
                <span aria-hidden="true">to</span>
                <input
                  aria-label="Maximum price"
                  type="number"
                  min="0"
                  value={filters.maxPrice}
                  onChange={(event) => updateFilter('maxPrice', event.target.value)}
                  placeholder="Max"
                />
              </div>
            </fieldset>
            <label>
              <span>Sort by</span>
              <select value={filters.sortBy} onChange={(event) => updateFilter('sortBy', event.target.value)}>
                <option value="featured">Featured</option>
                <option value="newest">Newest</option>
                <option value="price-low">Price: low to high</option>
                <option value="price-high">Price: high to low</option>
                <option value="name">Name</option>
              </select>
            </label>
          </div>
          {categoriesError && (
            <div className="nav-search-category-error" role="status">
              <span>{categoriesError}</span>
              <button type="button" onClick={loadCategories}>Retry categories</button>
            </div>
          )}
          {categoriesLoading && !categories.length && (
            <p className="nav-search-status" role="status">Loading categories…</p>
          )}
          <div className="nav-search-footer">
            <span aria-live="polite">{matchingProducts.length} matching products</span>
            <div>
              <button type="button" className="nav-search-clear" onClick={clearFilters}>Clear all</button>
              <button type="submit" className="nav-search-submit">Apply filters</button>
            </div>
          </div>
        </form>
      </div>
    </header>
  );
};

export default Navbar;