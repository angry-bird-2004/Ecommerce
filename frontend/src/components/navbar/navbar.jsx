import React, { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import './navbar.css';
import logo from '../Frontend_Assets/logo.png';
import cart_icon from '../Frontend_Assets/cart_icon.png';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { ShopContext } from '../../context/ShopContext';
import {
  FiArrowLeft,
  FiArrowRight,
  FiChevronDown,
  FiChevronRight,
  FiMenu,
  FiMoon,
  FiSearch,
  FiSun,
  FiX,
} from 'react-icons/fi';
import { buildProductCategories } from '../../utils/catalog';

const hasDesktopHover = () =>
  typeof window !== 'undefined' &&
  window.matchMedia('(min-width: 961px) and (hover: hover) and (pointer: fine)').matches;

const flattenAllCategories = (categories) => {
  const results = [];
  const walk = (nodes, rootSlug, trailNames, trailSlugs) => {
    nodes.forEach((node) => {
      const nextNames = [...trailNames, node.name];
      const nextSlugs = [...trailSlugs, node.slug];
      const subPath = nextSlugs.slice(1).join('/');
      results.push({
        key: nextSlugs.join('/'),
        name: node.name,
        slug: node.slug,
        rootSlug,
        path: node.path || subPath,
        trailLabel: nextNames.join(' › '),
        isRoot: nextSlugs.length === 1,
      });
      if (node.subcategories?.length) {
        walk(node.subcategories, rootSlug, nextNames, nextSlugs);
      }
    });
  };
  categories.forEach((cat) => walk([cat], cat.slug, [], []));
  return results;
};

const countDescendants = (node) => {
  if (!node?.subcategories?.length) return 0;
  return node.subcategories.reduce((sum, child) => sum + 1 + countDescendants(child), 0);
};

// Recursive nested list for Level 4+ inside Column 3
const DeepLeafList = ({ items, categorySlug, parentPath, activeSubParam, onNavigate }) => {
  const [expanded, setExpanded] = useState({});

  if (!items?.length) return null;

  return (
    <ul className="miller-leaf-sublist">
      {items.map((item) => {
        const currentPath = [...parentPath, item.slug];
        const pathString = item.path || currentPath.join('/');
        const hasChildren = item.subcategories?.length > 0;
        const isOpen =
          Boolean(expanded[pathString]) ||
          (activeSubParam && activeSubParam.startsWith(`${pathString}/`));
        const isCurrent = activeSubParam === pathString;

        return (
          <li key={pathString} className="miller-leaf-subitem">
            <div className="miller-leaf-row">
              <Link
                to={`/shop?category=${encodeURIComponent(categorySlug)}&subcategory=${encodeURIComponent(pathString)}`}
                className={`miller-leaf-link is-nested${isCurrent ? ' is-current' : ''}`}
                onClick={onNavigate}
              >
                {item.name}
              </Link>
              {hasChildren && (
                <button
                  type="button"
                  className={`miller-expand-btn${isOpen ? ' is-open' : ''}`}
                  aria-expanded={isOpen}
                  aria-label={`Toggle ${item.name} subcategories`}
                  onClick={() =>
                    setExpanded((prev) => ({ ...prev, [pathString]: !prev[pathString] }))
                  }
                >
                  <FiChevronRight size={13} aria-hidden="true" />
                </button>
              )}
            </div>
            {hasChildren && isOpen && (
              <DeepLeafList
                items={item.subcategories}
                categorySlug={categorySlug}
                parentPath={currentPath}
                activeSubParam={activeSubParam}
                onNavigate={onNavigate}
              />
            )}
          </li>
        );
      })}
    </ul>
  );
};

const Navbar = ({ theme, onThemeToggle }) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [categoriesOpen, setCategoriesOpen] = useState(false);
  const [activeCategorySlug, setActiveCategorySlug] = useState('');
  const [activeSubSlug, setActiveSubSlug] = useState('');
  const [mobileStack, setMobileStack] = useState([]);
  const [categorySearch, setCategorySearch] = useState('');
  const [searchParams, setSearchParams] = useSearchParams();
  const [searchQuery, setSearchQuery] = useState(() => searchParams.get('search') || '');

  const headerRef = useRef(null);
  const searchInputRef = useRef(null);
  const catSearchInputRef = useRef(null);
  const closeTimerRef = useRef(null);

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

  const urlCategory = searchParams.get('category') || '';
  const urlSubcategory = searchParams.get('subcategory') || '';

  const categories = useMemo(
    () => buildProductCategories(managedCategories, allProducts),
    [allProducts, managedCategories]
  );

  const menuCategories = useMemo(() => {
    if (!allProducts.length) return categories;
    const availableSlugs = new Set(
      allProducts.filter((p) => p.available !== false).map((p) => p.category)
    );
    return categories.filter((entry) => availableSlugs.has(entry.slug));
  }, [allProducts, categories]);

  const flatSearchIndex = useMemo(() => flattenAllCategories(menuCategories), [menuCategories]);

  const trimmedCatSearch = categorySearch.trim().toLowerCase();
  const searchMatches = useMemo(() => {
    if (!trimmedCatSearch) return [];
    return flatSearchIndex
      .filter((item) =>
        `${item.name} ${item.slug} ${item.trailLabel}`.toLowerCase().includes(trimmedCatSearch)
      )
      .slice(0, 18);
  }, [flatSearchIndex, trimmedCatSearch]);

  // Sync active Level 1 category when opening
  useEffect(() => {
    if (categoriesOpen && menuCategories.length) {
      const exists = menuCategories.some((c) => c.slug === activeCategorySlug);
      if (!exists) {
        const fromUrl = menuCategories.find((c) => c.slug === urlCategory);
        const nextCat = fromUrl || menuCategories[0];
        setActiveCategorySlug(nextCat.slug);
        setActiveSubSlug(nextCat.subcategories?.[0]?.slug || '');
      }
    }
  }, [categoriesOpen, menuCategories, activeCategorySlug, urlCategory]);

  const selectedCategory =
    menuCategories.find((entry) => entry.slug === activeCategorySlug) || menuCategories[0] || null;

  // Sync active Level 2 subcategory when Level 1 changes
  useEffect(() => {
    if (!selectedCategory) return;
    const subs = selectedCategory.subcategories || [];
    if (!subs.length) {
      setActiveSubSlug('');
      return;
    }
    const stillValid = subs.some((s) => s.slug === activeSubSlug);
    if (!stillValid) setActiveSubSlug(subs[0].slug);
  }, [selectedCategory, activeSubSlug]);

  const selectedSubcategory =
    selectedCategory?.subcategories?.find((s) => s.slug === activeSubSlug) ||
    selectedCategory?.subcategories?.[0] ||
    null;

  // Featured product preview matching the hovered category
  const featuredProduct = useMemo(() => {
    if (!allProducts.length || !selectedCategory) return null;
    const inCategory = allProducts.filter(
      (p) => p.available !== false && p.category === selectedCategory.slug
    );
    if (!inCategory.length) return allProducts.find((p) => p.available !== false) || null;
    return inCategory[0];
  }, [allProducts, selectedCategory]);

  const clearHoverClose = () => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  };

  const scheduleHoverClose = () => {
    clearHoverClose();
    closeTimerRef.current = setTimeout(() => {
      setCategoriesOpen(false);
    }, 200);
  };

  const closeMenu = useCallback(() => {
    clearHoverClose();
    setMenuOpen(false);
    setSearchOpen(false);
    setCategoriesOpen(false);
    setCategorySearch('');
    setMobileStack([]);
  }, []);

  useEffect(() => () => clearHoverClose(), []);

  useEffect(() => {
    if (!menuOpen && !searchOpen && !categoriesOpen) return undefined;
    const handleOutsideClick = (e) => {
      if (!headerRef.current?.contains(e.target)) closeMenu();
    };
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') closeMenu();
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

  const activeMenu =
    location.pathname === '/' || location.pathname === '/shop'
      ? 'shop'
      : location.pathname.slice(1).split('/')[0];

  const navLinks = [
    ['shop', 'Shop', '/shop'],
    ['categories', 'Categories', ''],
    ['new-arrivals', 'New Arrivals', '/shop?sortBy=newest'],
    ['myorders', 'My Orders', '/myorders'],
    ['settings', 'Settings', '/settings'],
  ];

  // Mobile drill-down state
  const currentMobileNode = mobileStack.length ? mobileStack[mobileStack.length - 1] : null;
  const currentMobileItems = currentMobileNode ? currentMobileNode.subcategories : menuCategories;
  const mobileRootSlug = mobileStack[0]?.slug || '';
  const mobileSubPath = mobileStack.slice(1).map((n) => n.slug).join('/');

  const renderSearchResult = (entry) => {
    const url = entry.isRoot
      ? `/shop?category=${encodeURIComponent(entry.rootSlug)}`
      : `/shop?category=${encodeURIComponent(entry.rootSlug)}&subcategory=${encodeURIComponent(entry.path)}`;
    return (
      <Link key={entry.key} to={url} className="miller-search-result" onClick={closeMenu}>
        <span className="miller-search-result-name">{entry.name}</span>
        {!entry.isRoot && <span className="miller-search-result-path">{entry.trailLabel}</span>}
      </Link>
    );
  };

  return (
    <>
      {categoriesOpen && (
        <div className="mega-backdrop" aria-hidden="true" onClick={closeMenu} />
      )}

      <header className="navbar-modern">
        <div className="navbar-container" ref={headerRef}>
          {/* Brand Logo */}
          <Link to="/" className="nav-logo" onClick={closeMenu} aria-label="Matrix home">
            <img src={logo} alt="Matrix Logo" />
            <span>Matrix</span>
          </Link>

          {/* Mobile Menu Toggle */}
          <button
            type="button"
            className={`nav-dropdown-btn${menuOpen ? ' open' : ''}`}
            aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={menuOpen}
            onClick={() => {
              setSearchOpen(false);
              setCategoriesOpen(false);
              setMobileStack([]);
              setMenuOpen((open) => !open);
            }}
          >
            {menuOpen ? <FiX size={20} aria-hidden="true" /> : <FiMenu size={20} aria-hidden="true" />}
          </button>

          {/* Navigation Links */}
          <nav
            className={`nav-menu${menuOpen ? ' nav-menu-visible' : ''}`}
            aria-label="Main navigation"
          >
            {navLinks.map(([id, label, href]) => {
              if (id === 'categories') {
                return (
                  <div
                    className="nav-category-control"
                    key={id}
                    onMouseEnter={() => {
                      if (hasDesktopHover()) {
                        clearHoverClose();
                        setCategoriesOpen(true);
                      }
                    }}
                    onMouseLeave={() => {
                      if (hasDesktopHover()) scheduleHoverClose();
                    }}
                  >
                    <button
                      type="button"
                      className={`nav-link nav-category-trigger${categoriesOpen || urlCategory ? ' active' : ''}`}
                      aria-expanded={categoriesOpen}
                      aria-haspopup="true"
                      aria-controls="nav-category-mega"
                      onClick={() => {
                        setSearchOpen(false);
                        setCategoriesOpen((open) => {
                          const next = hasDesktopHover() || !open;
                          if (!next) setMobileStack([]);
                          return next;
                        });
                      }}
                    >
                      {label}
                      <FiChevronDown aria-hidden="true" />
                    </button>

                    {categoriesOpen && (
                      <div
                        className="nav-category-mega"
                        id="nav-category-mega"
                        role="region"
                        aria-label="Browse categories"
                      >
                        {/* ===== DESKTOP 3-COLUMN MILLER DRAWER ===== */}
                        <div className="miller-desktop">
                          {/* Column 1: Top-Level Categories Rail */}
                          <aside className="miller-rail">
                            <label className="nav-category-search">
                              <FiSearch aria-hidden="true" />
                              <input
                                ref={catSearchInputRef}
                                type="search"
                                value={categorySearch}
                                onChange={(e) => setCategorySearch(e.target.value)}
                                placeholder="Search categories..."
                                aria-label="Search categories"
                              />
                              {categorySearch && (
                                <button
                                  type="button"
                                  className="nav-category-search-clear"
                                  aria-label="Clear category search"
                                  onClick={() => {
                                    setCategorySearch('');
                                    catSearchInputRef.current?.focus();
                                  }}
                                >
                                  <FiX size={14} aria-hidden="true" />
                                </button>
                              )}
                            </label>

                            <div className="miller-list">
                              {menuCategories.map((entry) => {
                                const isActive =
                                  !trimmedCatSearch && selectedCategory?.slug === entry.slug;
                                const subCount = countDescendants(entry);
                                return (
                                  <div
                                    key={entry.slug}
                                    className={`miller-rail-item${isActive ? ' active' : ''}`}
                                    onMouseEnter={() => {
                                      if (hasDesktopHover()) {
                                        setCategorySearch('');
                                        setActiveCategorySlug(entry.slug);
                                      }
                                    }}
                                  >
                                    <Link
                                      to={`/shop?category=${encodeURIComponent(entry.slug)}`}
                                      className="miller-label"
                                      onClick={closeMenu}
                                    >
                                      {entry.name}
                                    </Link>
                                    <span className="miller-meta">
                                      {subCount > 0 && (
                                        <span className="miller-badge">{subCount}</span>
                                      )}
                                      {entry.subcategories?.length > 0 && (
                                        <button
                                          type="button"
                                          className="miller-rail-expand"
                                          aria-label={`Browse ${entry.name} subcategories`}
                                          aria-expanded={isActive}
                                          onClick={() => {
                                            setCategorySearch('');
                                            setActiveCategorySlug(entry.slug);
                                          }}
                                        >
                                          <FiChevronRight size={15} aria-hidden="true" />
                                        </button>
                                      )}
                                    </span>
                                  </div>
                                );
                              })}

                              {!menuCategories.length && (
                                <p className="nav-category-empty">
                                  {categoriesLoading
                                    ? 'Loading categories…'
                                    : 'No categories available yet.'}
                                </p>
                              )}

                              {categoriesError && (
                                <button
                                  type="button"
                                  className="nav-category-retry"
                                  onClick={loadCategories}
                                >
                                  Retry categories
                                </button>
                              )}
                            </div>

                            <div className="miller-rail-footer">
                              <Link to="/shop" onClick={closeMenu}>
                                View all products <FiArrowRight size={15} aria-hidden="true" />
                              </Link>
                            </div>
                          </aside>

                          {/* Right Workspace: Breadcrumb + Columns 2, 3 & Featured Card */}
                          <div className="miller-workspace">
                            <div className="miller-breadcrumb">
                              <Link to="/shop" onClick={closeMenu}>
                                Categories
                              </Link>
                              {trimmedCatSearch ? (
                                <>
                                  <FiChevronRight size={13} aria-hidden="true" />
                                  <span className="miller-bc-active">
                                    Search results ({searchMatches.length})
                                  </span>
                                </>
                              ) : (
                                <>
                                  {selectedCategory && (
                                    <>
                                      <FiChevronRight size={13} aria-hidden="true" />
                                      <Link
                                        to={`/shop?category=${encodeURIComponent(selectedCategory.slug)}`}
                                        className={!selectedSubcategory ? 'miller-bc-active' : ''}
                                        onClick={closeMenu}
                                      >
                                        {selectedCategory.name}
                                      </Link>
                                    </>
                                  )}
                                  {selectedSubcategory && (
                                    <>
                                      <FiChevronRight size={13} aria-hidden="true" />
                                      <Link
                                        to={`/shop?category=${encodeURIComponent(
                                          selectedCategory.slug
                                        )}&subcategory=${encodeURIComponent(
                                          selectedSubcategory.path || selectedSubcategory.slug
                                        )}`}
                                        className="miller-bc-active"
                                        onClick={closeMenu}
                                      >
                                        {selectedSubcategory.name}
                                      </Link>
                                    </>
                                  )}
                                </>
                              )}
                            </div>

                            {trimmedCatSearch ? (
                              <div className="miller-search-pane">
                                {searchMatches.length > 0 ? (
                                  <div className="miller-search-grid">
                                    {searchMatches.map(renderSearchResult)}
                                  </div>
                                ) : (
                                  <p className="nav-category-empty">
                                    No matching categories found. Try another keyword.
                                  </p>
                                )}
                              </div>
                            ) : (
                              <div className="miller-columns">
                                {/* Column 2: Level 2 Sub-Groups */}
                                <div className="miller-col">
                                  <p className="miller-col-heading">
                                    {selectedCategory?.name || 'Subcategories'}
                                  </p>
                                  {selectedCategory?.subcategories?.length > 0 ? (
                                    <div className="miller-col-list">
                                      {selectedCategory.subcategories.map((sub) => {
                                        const isActive = selectedSubcategory?.slug === sub.slug;
                                        const subPath = sub.path || sub.slug;
                                        return (
                                          <Link
                                            key={subPath}
                                            to={`/shop?category=${encodeURIComponent(
                                              selectedCategory.slug
                                            )}&subcategory=${encodeURIComponent(subPath)}`}
                                            className={`miller-col-item${isActive ? ' active' : ''}`}
                                            onMouseEnter={() => {
                                              if (hasDesktopHover()) setActiveSubSlug(sub.slug);
                                            }}
                                            onClick={closeMenu}
                                          >
                                            <span>{sub.name}</span>
                                            {sub.subcategories?.length > 0 && (
                                              <FiChevronRight size={14} aria-hidden="true" />
                                            )}
                                          </Link>
                                        );
                                      })}
                                    </div>
                                  ) : (
                                    <p className="nav-category-empty">No subcategories here yet.</p>
                                  )}
                                </div>

                                {/* Column 3: Level 3+ Leaf Items */}
                                <div className="miller-col">
                                  {selectedSubcategory ? (
                                    <>
                                      <p className="miller-col-heading">
                                        {selectedSubcategory.name}
                                      </p>
                                      {selectedSubcategory.subcategories?.length > 0 ? (
                                        <div className="miller-col-list">
                                          {selectedSubcategory.subcategories.map((leaf) => {
                                            const leafPath =
                                              leaf.path ||
                                              `${selectedSubcategory.slug}/${leaf.slug}`;
                                            const isCurrent = urlSubcategory === leafPath;
                                            return (
                                              <div key={leafPath} className="miller-leaf-group">
                                                <Link
                                                  to={`/shop?category=${encodeURIComponent(
                                                    selectedCategory.slug
                                                  )}&subcategory=${encodeURIComponent(leafPath)}`}
                                                  className={`miller-leaf-link${isCurrent ? ' is-current' : ''}`}
                                                  onClick={closeMenu}
                                                >
                                                  {leaf.name}
                                                </Link>
                                                <DeepLeafList
                                                  items={leaf.subcategories}
                                                  categorySlug={selectedCategory.slug}
                                                  parentPath={[selectedSubcategory.slug, leaf.slug]}
                                                  activeSubParam={urlSubcategory}
                                                  onNavigate={closeMenu}
                                                />
                                              </div>
                                            );
                                          })}
                                        </div>
                                      ) : (
                                        <p className="nav-category-empty">
                                          Shop all items in {selectedSubcategory.name}.
                                        </p>
                                      )}
                                    </>
                                  ) : null}
                                </div>

                                {/* Column 4: Featured Product Preview Card */}
                                {featuredProduct && (
                                  <div className="miller-featured">
                                    <div className="miller-featured-card">
                                      <div className="miller-featured-thumb">
                                        <img
                                          src={featuredProduct.image}
                                          alt={featuredProduct.name}
                                        />
                                      </div>
                                      <div className="miller-featured-info">
                                        <span className="miller-featured-tag">Featured</span>
                                        <h4>{featuredProduct.name}</h4>
                                        {featuredProduct.new_price !== undefined && (
                                          <p className="miller-featured-price">
                                            ${featuredProduct.new_price}
                                          </p>
                                        )}
                                      </div>
                                      <Link
                                        to={`/shop?category=${encodeURIComponent(
                                          selectedCategory?.slug || featuredProduct.category
                                        )}`}
                                        className="miller-featured-cta"
                                        onClick={closeMenu}
                                      >
                                        Explore Collection{' '}
                                        <FiArrowRight size={14} aria-hidden="true" />
                                      </Link>
                                    </div>
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        </div>

                        {/* ===== MOBILE STEP-BY-STEP DRILL-DOWN ===== */}
                        <div className="mega-mobile-view">
                          <label className="nav-category-search">
                            <FiSearch aria-hidden="true" />
                            <input
                              type="search"
                              value={categorySearch}
                              onChange={(e) => setCategorySearch(e.target.value)}
                              placeholder="Search categories..."
                              aria-label="Search categories"
                            />
                            {categorySearch && (
                              <button
                                type="button"
                                className="nav-category-search-clear"
                                aria-label="Clear category search"
                                onClick={() => setCategorySearch('')}
                              >
                                <FiX size={14} aria-hidden="true" />
                              </button>
                            )}
                          </label>

                          {trimmedCatSearch ? (
                            <div className="mega-mobile-list">
                              {searchMatches.length > 0 ? (
                                searchMatches.map(renderSearchResult)
                              ) : (
                                <p className="nav-category-empty">No matching categories.</p>
                              )}
                            </div>
                          ) : (
                            <>
                              {currentMobileNode && (
                                <div className="mega-mobile-header">
                                  <button
                                    type="button"
                                    className="mega-mobile-back"
                                    onClick={() => setMobileStack((s) => s.slice(0, -1))}
                                  >
                                    <FiArrowLeft size={16} aria-hidden="true" />
                                    <span>
                                      {mobileStack.length > 1
                                        ? mobileStack[mobileStack.length - 2].name
                                        : 'All Categories'}
                                    </span>
                                  </button>

                                  <Link
                                    to={
                                      mobileSubPath
                                        ? `/shop?category=${encodeURIComponent(
                                            mobileRootSlug
                                          )}&subcategory=${encodeURIComponent(mobileSubPath)}`
                                        : `/shop?category=${encodeURIComponent(mobileRootSlug)}`
                                    }
                                    className="mega-mobile-shop-all"
                                    onClick={closeMenu}
                                  >
                                    View {currentMobileNode.name}
                                  </Link>
                                </div>
                              )}

                              <div className="mega-mobile-list">
                                {currentMobileItems.map((item) => {
                                  const hasChildren = item.subcategories?.length > 0;
                                  const isRoot = mobileStack.length === 0;
                                  const itemUrl = isRoot
                                    ? `/shop?category=${encodeURIComponent(item.slug)}`
                                    : `/shop?category=${encodeURIComponent(
                                        mobileRootSlug
                                      )}&subcategory=${encodeURIComponent(
                                        item.path ||
                                          [...mobileStack.slice(1).map((n) => n.slug), item.slug].join('/')
                                      )}`;

                                  if (hasChildren) {
                                    return (
                                      <div
                                        key={item.path || item.slug}
                                        className="mega-mobile-row"
                                      >
                                        <Link
                                          to={itemUrl}
                                          className="mega-mobile-item"
                                          onClick={closeMenu}
                                        >
                                          {item.name}
                                        </Link>
                                        <button
                                          type="button"
                                          className="mega-mobile-expand"
                                          aria-label={`Browse ${item.name} subcategories`}
                                          onClick={() => setMobileStack((s) => [...s, item])}
                                        >
                                          <span className="miller-badge">
                                            {countDescendants(item)}
                                          </span>
                                          <FiChevronRight size={16} aria-hidden="true" />
                                        </button>
                                      </div>
                                    );
                                  }

                                  return (
                                    <Link
                                      key={item.path || item.slug}
                                      to={itemUrl}
                                      className="mega-mobile-item"
                                      onClick={closeMenu}
                                    >
                                      <span>{item.name}</span>
                                    </Link>
                                  );
                                })}
                              </div>
                            </>
                          )}

                          <div className="miller-rail-footer">
                            <Link to="/shop" onClick={closeMenu}>
                              View all products <FiArrowRight size={15} aria-hidden="true" />
                            </Link>
                          </div>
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
              <Link className="nav-link nav-mobile-login" to="/login" onClick={closeMenu}>
                Login
              </Link>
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
              {theme === 'dark' ? <FiSun aria-hidden="true" /> : <FiMoon aria-hidden="true" />}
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
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search products..."
                    aria-label="Search products"
                  />
                  <button
                    type="submit"
                    className="nav-search-submit"
                    aria-label="Submit product search"
                  >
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
              <Link className="nav-login-button" to="/login" onClick={closeMenu}>
                Login
              </Link>
            )}

            <Link
              className="nav-cart-link"
              to="/cart"
              aria-label={`Cart, ${getTotalCartItems()} items`}
            >
              <img src={cart_icon} alt="Cart" />
              <span className="nav-cart-count">{getTotalCartItems()}</span>
            </Link>
          </div>
        </div>
      </header>
    </>
  );
};

export default Navbar;