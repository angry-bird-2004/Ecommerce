import React, { useContext, useEffect, useRef, useState } from 'react';
import './navbar.css';
import logo from '../Frontend_Assets/logo.png';
import cart_icon from '../Frontend_Assets/cart_icon.png';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ShopContext } from '../../context/ShopContext';
import { IoIosArrowDropdownCircle } from 'react-icons/io';

const Navbar = ({ theme, onThemeToggle }) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [search, setSearch] = useState('');
  const menuRef = useRef(null);
  const menuToggleRef = useRef(null);
  const { getTotalCartItems, clearCart } = useContext(ShopContext);
  const location = useLocation();
  const navigate = useNavigate();

  const closeMenu = () => setMenuOpen(false);

  useEffect(() => {
    if (!menuOpen) return undefined;

    const handleOutsideClick = (event) => {
      if (!menuRef.current?.contains(event.target) && !menuToggleRef.current?.contains(event.target)) {
        setMenuOpen(false);
      }
    };

    document.addEventListener('pointerdown', handleOutsideClick);
    return () => document.removeEventListener('pointerdown', handleOutsideClick);
  }, [menuOpen]);

  const submitSearch = (event) => {
    event.preventDefault();
    const query = search.trim();
    navigate(query ? `/shop?search=${encodeURIComponent(query)}` : '/shop');
    closeMenu();
  };

  const logout = () => {
    localStorage.removeItem('auth-token');
    clearCart();
    navigate('/');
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
      <div className="navbar-container">
        
        {/* Brand Logo */}
        <Link to="/" className="nav-logo" onClick={closeMenu} aria-label="Shopper home">
          <img src={logo} alt="Shopper Logo" />
          <span>Shopper</span>
        </Link>

        {/* Mobile Dropdown Button */}
        <button
          ref={menuToggleRef}
          type="button"
          className={`nav-dropdown-btn ${menuOpen ? ' open' : ''}`}
          aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((open) => !open)}
        >
          <IoIosArrowDropdownCircle size={28} aria-hidden="true" />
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
        </nav>

        {/* Right Action Elements */}
        <div className="nav-actions">
          <form className="nav-search" role="search" onSubmit={submitSearch}>
            <input
              type="search"
              aria-label="Search products"
              placeholder="Search products..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
            <button type="submit" aria-label="Submit product search">Search</button>
          </form>

          <button
            type="button"
            className="theme-toggle"
            onClick={onThemeToggle}
            aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
            title={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
          >
            {theme === 'light' ? '☾' : '☀'}
          </button>

          {localStorage.getItem('auth-token') ? (
            <button type="button" className="nav-login-button" onClick={logout}>Logout</button>
          ) : (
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