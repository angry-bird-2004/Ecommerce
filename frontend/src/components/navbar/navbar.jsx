import React, { useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import './navbar.css';
import logo from '../Frontend_Assets/logo.png';
import cart_icon from '../Frontend_Assets/cart_icon.png';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { ShopContext } from '../../context/ShopContext';
import { FiArrowLeft, FiArrowUpRight, FiChevronDown, FiChevronRight, FiMenu, FiMoon, FiSearch, FiSun, FiX } from 'react-icons/fi';
import { buildProductCategories } from '../../utils/catalog';

const hasDesktopCategoryHover = () => (
  window.matchMedia('(min-width: 961px) and (hover: hover) and (pointer: fine)').matches
);

const Navbar = ({ theme, onThemeToggle }) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [categoriesOpen, setCategoriesOpen] = useState(false);
  const [activeCategorySlug, setActiveCategorySlug] = useState('');
  const [categorySearch, setCategorySearch] = useState('');
  const [searchParams, setSearchParams] = useSearchParams();
  const [searchQuery, setSearchQuery] = useState(() => searchParams.get('search') || '');
  const headerRef = useRef(null);
  const searchInputRef = useRef(null);
  const categoryColumnsRef = useRef(null);
  const categoryOptionRefs = useRef(new Map());
  const categoryBackRef = useRef(null);
  const [subcategoryPanelTop, setSubcategoryPanelTop] = useState(0);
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

  const categories = useMemo(
    () => buildProductCategories(managedCategories, allProducts),
    [allProducts, managedCategories]
  );

  const menuCategories = useMemo(() => {
    if (!allProducts.length) return categories;
    const categoriesWithProducts = new Set(
      allProducts
        .filter((product) => product.available !== false)
        .map((product) => product.category)
    );
    return categories.filter((entry) => categoriesWithProducts.has(entry.slug));
  }, [allProducts, categories]);
  const filteredMenuCategories = useMemo(() => {
    const query = categorySearch.trim().toLowerCase();
    if (!query) return menuCategories;
    return menuCategories.filter((entry) => (
      `${entry.name} ${entry.slug} ${entry.subcategories.map((child) => `${child.name} ${child.slug}`).join(' ')}`
        .toLowerCase()
        .includes(query)
    ));
  }, [categorySearch, menuCategories]);

  const selectedCategory = filteredMenuCategories.find((entry) => entry.slug === activeCategorySlug);
  const menuCategory = selectedCategory?.subcategories.length ? selectedCategory : null;

  const updateSubcategoryPosition = useCallback(() => {
    if (!menuCategory) return;
    const activeOption = categoryOptionRefs.current.get(menuCategory.slug);
    const columns = categoryColumnsRef.current;
    if (!activeOption || !columns) return;

    const nextTop = Math.max(
      0,
      activeOption.getBoundingClientRect().top - columns.getBoundingClientRect().top
    );
    setSubcategoryPanelTop((currentTop) => currentTop === nextTop ? currentTop : nextTop);
  }, [menuCategory]);

  useLayoutEffect(() => {
    updateSubcategoryPosition();
  }, [updateSubcategoryPosition]);

  const closeMenu = useCallback(() => {
    setMenuOpen(false);
    setSearchOpen(false);
    setCategoriesOpen(false);
    setCategorySearch('');
    setActiveCategorySlug('');
  }, []);

  useEffect(() => {
    if (!menuOpen && !searchOpen && !categoriesOpen) return undefined;

    const handleOutsideClick = (event) => {
      if (!headerRef.current?.contains(event.target)) {
        closeMenu();
      }
    };
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        closeMenu();
      }
    };

    document.addEventListener('pointerdown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [categoriesOpen, closeMenu, menuOpen, searchOpen]);

  useEffect(() => {
    setSearchQuery(searchParams.get('search') || '');
  }, [searchParams]);

  useEffect(() => {
    if (searchOpen) searchInputRef.current?.focus();
  }, [searchOpen]);

  useEffect(() => {
    if (menuCategory && window.matchMedia('(max-width: 960px)').matches) {
      categoryBackRef.current?.focus();
    }
  }, [menuCategory]);

  const submitSearch = (event) => {
    event.preventDefault();
    const params = new URLSearchParams(searchParams);
    const query = searchQuery.trim();
    if (query) params.set('search', query);
    else params.delete('search');

    if (location.pathname !== '/shop') {
      navigate({ pathname: '/shop', search: params.toString() ? `?${params}` : '' });
    } else {
      setSearchParams(params);
    }
    setSearchOpen(false);
    setMenuOpen(false);
  };

  const activeMenu = location.pathname === '/' || location.pathname === '/shop'
    ? 'shop'
    : location.pathname.slice(1).split('/')[0];

  const navLinks = [
    ['shop', 'Shop', '/shop'],
    ['categories', 'Categories', ''],
    ['new-arrivals', 'New Arrivals', '/shop?sortBy=newest'],
    ['myorders', 'My Orders', '/myorders'],
    ['settings', 'Settings', '/settings'],
  ];

  return (
    <header className="navbar-modern">
      <div className="navbar-container" ref={headerRef}>

        {/* Brand Logo */}
        <Link to="/" className="nav-logo" onClick={closeMenu} aria-label="Matrix home">
          <img src={logo} alt="Matrix Logo" />
          <span>Matrix</span>
        </Link>

        {/* Mobile Dropdown Button */}
        <button
          type="button"
          className={`nav-dropdown-btn ${menuOpen ? ' open' : ''}`}
          aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={menuOpen}
          onClick={() => {
            setSearchOpen(false);
            setCategoriesOpen(false);
            setMenuOpen((open) => !open);
          }}
        >
          {menuOpen ? <FiX size={21} aria-hidden="true" /> : <FiMenu size={21} aria-hidden="true" />}
        </button>

        {/* Navigation Links */}
        <nav
          className={`nav-menu${menuOpen ? ' nav-menu-visible' : ''}${categoriesOpen ? ' nav-menu-categories-open' : ''}`}
          aria-label="Main navigation"
        >
          {navLinks.map(([id, label, href]) => {
            if (id === 'categories') {
              return (
                <div
                  className="nav-category-control"
                  key={id}
                  onMouseEnter={() => {
                    if (hasDesktopCategoryHover()) {
                      setCategoriesOpen(true);
                    }
                  }}
                  onMouseLeave={() => {
                    if (hasDesktopCategoryHover()) {
                      setCategoriesOpen(false);
                      setActiveCategorySlug('');
                    }
                  }}
                >
                  <button
                    type="button"
                    className={`nav-link nav-category-trigger${categoriesOpen ? ' active' : ''}`}
                    aria-expanded={categoriesOpen}
                    aria-haspopup="true"
                    aria-controls="nav-category-mega"
                    onClick={() => {
                      setSearchOpen(false);
                      if (hasDesktopCategoryHover()) {
                        setCategoriesOpen(true);
                      } else {
                        setActiveCategorySlug('');
                        setCategoriesOpen((open) => !open);
                      }
                    }}
                  >
                    {label}
                    <FiChevronDown aria-hidden="true" />
                  </button>
                  {categoriesOpen && (
                    <div className="nav-category-mega" id="nav-category-mega" aria-label="Browse categories">
                      <label className="nav-category-search">
                        <FiSearch aria-hidden="true" />
                        <input
                          type="search"
                          value={categorySearch}
                          onChange={(event) => setCategorySearch(event.target.value)}
                          placeholder="Search categories..."
                          aria-label="Search categories"
                        />
                      </label>
                      <div
                        className={`nav-category-columns${menuCategory ? ' has-selection' : ''}`}
                        ref={categoryColumnsRef}
                      >
                        <div className="nav-category-list" onScroll={updateSubcategoryPosition}>
                          <p className="nav-category-eyebrow">Browse categories</p>
                          {filteredMenuCategories.map((entry) => (
                            <div
                              key={entry.slug}
                              className={`nav-category-option${menuCategory?.slug === entry.slug ? ' active' : ''}`}
                              ref={(element) => {
                                if (element) categoryOptionRefs.current.set(entry.slug, element);
                                else categoryOptionRefs.current.delete(entry.slug);
                              }}
                              onMouseEnter={() => {
                                if (hasDesktopCategoryHover()) {
                                  setActiveCategorySlug(entry.slug);
                                }
                              }}
                              onFocus={() => {
                                if (hasDesktopCategoryHover()) {
                                  setActiveCategorySlug(entry.slug);
                                }
                              }}
                            >
                              <Link
                                className="nav-category-option-link"
                                to={`/shop?category=${encodeURIComponent(entry.slug)}`}
                                onClick={closeMenu}
                              >
                                {entry.name}
                              </Link>
                              {entry.subcategories.length > 0 && (
                                <button
                                  type="button"
                                  className="nav-category-expand"
                                  aria-label={`Show ${entry.name} subcategories`}
                                  aria-expanded={menuCategory?.slug === entry.slug}
                                  aria-controls="nav-category-subcategories"
                                  onClick={() => {
                                    setActiveCategorySlug((current) => current === entry.slug ? '' : entry.slug);
                                  }}
                                >
                                  <FiChevronRight aria-hidden="true" />
                                </button>
                              )}
                            </div>
                          ))}
                          {!filteredMenuCategories.length && (
                            <p className="nav-category-empty">
                              {categorySearch
                                ? 'No matching categories. Try a different search.'
                                : categoriesLoading
                                  ? 'Loading categories…'
                                  : 'No categories are available yet.'}
                            </p>
                          )}
                          {categoriesError && (
                            <button type="button" className="nav-category-retry" onClick={loadCategories}>
                              Retry categories
                            </button>
                          )}
                        </div>

                        {menuCategory && (
                          <div
                            className="nav-category-subcategories"
                            id="nav-category-subcategories"
                            aria-label={`${menuCategory.name} subcategories`}
                            style={{ top: `${subcategoryPanelTop}px` }}
                          >
                            <div className="nav-category-subcategory-header">
                              <button
                                type="button"
                                className="nav-category-back"
                                ref={categoryBackRef}
                                onClick={() => setActiveCategorySlug('')}
                              >
                                <FiArrowLeft aria-hidden="true" />
                                All categories
                              </button>
                              <p className="nav-category-eyebrow">{menuCategory.name}</p>
                            </div>
                            {menuCategory.subcategories.map((entry) => (
                              <Link
                                key={entry.slug}
                                to={`/shop?category=${encodeURIComponent(menuCategory.slug)}&subcategory=${encodeURIComponent(entry.slug)}`}
                                onClick={closeMenu}
                              >
                                {entry.name}
                                <FiArrowUpRight aria-hidden="true" />
                              </Link>
                            ))}
                          </div>
                        )}
                      </div>
                      <div className="nav-category-footer">
                        <Link to="/shop" onClick={closeMenu}>View all products</Link>
                      </div>
                    </div>
                  )}
                </div>
              );
            }

            return (
              <Link
                key={id}
                className={activeMenu === id ? 'nav-link active' : 'nav-link'}
                to={href}
                onClick={closeMenu}
              >
                {label}
              </Link>
            );
          })}
          {!localStorage.getItem('auth-token') && (
            <Link className="nav-link nav-mobile-login" to="/login" onClick={closeMenu}>Login</Link>
          )}
        </nav>

        {/* Right Action Elements */}
        <div className={`nav-actions${searchOpen ? ' search-expanded' : ''}`}>
          <button
            type="button"
            className="theme-toggle"
            onClick={onThemeToggle}
            aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
            title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
          >
            {theme === 'dark'
              ? <FiSun aria-hidden="true" />
              : <FiMoon aria-hidden="true" />}
          </button>

          <form
            id="navbar-search-panel"
            className={`nav-search-inline${searchOpen ? ' nav-search-inline-visible' : ''}`}
            role="search"
            onSubmit={submitSearch}
            aria-label="Search products"
          >
            {searchOpen && (
              <div className="nav-search-field">
                <input
                  id="navbar-search-input"
                  ref={searchInputRef}
                  type="search"
                  value={searchQuery}
                  onChange={(event) => setSearchQuery(event.target.value)}
                  placeholder="Search products"
                  aria-label="Search products"
                />
                <button type="submit" className="nav-search-submit" aria-label="Submit product search">
                  <FiSearch aria-hidden="true" />
                </button>
              </div>
            )}
            <button
              type="button"
              className={`nav-search-toggle${searchOpen ? ' open' : ''}`}
              aria-label={searchOpen ? 'Close product search' : 'Open product search'}
              aria-expanded={searchOpen}
              aria-controls="navbar-search-panel"
              onClick={() => {
                setMenuOpen(false);
                setCategoriesOpen(false);
                setSearchOpen((open) => !open);
              }}
            >
              {searchOpen ? <FiX aria-hidden="true" /> : <FiSearch aria-hidden="true" />}
            </button>
          </form>

          {!localStorage.getItem('auth-token') && (
            <Link className="nav-login-button" to="/login" onClick={closeMenu}>Login</Link>
          )}

          <Link className="nav-cart-link" to="/cart" aria-label={`Cart, ${getTotalCartItems()} items`}>
            <img src={cart_icon} alt="Cart" />
            <span className="nav-cart-count">{getTotalCartItems()}</span>
          </Link>
        </div>
      </div>
    </header>
  );
};

export default Navbar;