import React, { useContext, useEffect, useRef, useState } from 'react';
import './navbar.css';
import logo from '../Frontend_Assets/logo.png';
import cart_icon from '../Frontend_Assets/cart_icon.png';
import { Link, useLocation } from 'react-router-dom';
import { ShopContext } from '../../context/ShopContext';
import { IoIosArrowDropdownCircle } from 'react-icons/io';

const Navbar = () => {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);
  const menuToggleRef = useRef(null);
  const { getTotalCartItems } = useContext(ShopContext);
  const location = useLocation();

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