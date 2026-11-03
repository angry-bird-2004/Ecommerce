import React, { useContext, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ShopContext } from '../context/ShopContext';
import { apiUrl } from '../api';
import { FiArrowRight, FiCalendar, FiEdit2, FiLogOut, FiMail, FiMoon, FiPackage, FiSun, FiUser } from 'react-icons/fi';
import './Css/settings.css';

const activeStatuses = new Set(['pending', 'confirmed', 'processing', 'shipped']);

const SettingsPage = ({ theme, onThemeToggle }) => {
  const [profile, setProfile] = useState(null);
  const [profileForm, setProfileForm] = useState({ name: '', email: '' });
  const [editingProfile, setEditingProfile] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMessage, setProfileMessage] = useState('');
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(Boolean(localStorage.getItem('auth-token')));
  const [error, setError] = useState('');
  const { clearCart } = useContext(ShopContext);
  const navigate = useNavigate();
  const token = localStorage.getItem('auth-token');
  const profileInitials = profile?.name
    ?.trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('');

  useEffect(() => {
    let active = true;
    if (!token) {
      setLoading(false);
      return undefined;
    }

    const request = async (path) => {
      const response = await fetch(apiUrl(path), { headers: { 'auth-token': token } });
      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.message || `Could not load ${path}`);
      }
      return data;
    };

    Promise.all([request('/profile'), request('/myorders')])
      .then(([profileData, orderData]) => {
        if (!active) return;
        setProfile(profileData.profile);
        setProfileForm({ name: profileData.profile.name, email: profileData.profile.email });
        const loadedOrders = Array.isArray(orderData.orders) ? orderData.orders : [];
        setOrders(loadedOrders.filter((order) =>
          activeStatuses.has(String(order.status).toLowerCase())
        ));
      })
      .catch((requestError) => {
        if (active) setError(requestError.message || 'Could not load account settings');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => { active = false; };
  }, [token]);

  const logout = () => {
    localStorage.removeItem('auth-token');
    clearCart();
    navigate('/', { replace: true });
  };

  const saveProfile = async (event) => {
    event.preventDefault();
    setProfileMessage('');
    setSavingProfile(true);
    try {
      const response = await fetch(apiUrl('/profile'), {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'auth-token': token,
        },
        body: JSON.stringify(profileForm),
      });
      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.message || 'Could not update your profile');
      }
      setProfile(data.profile);
      setProfileForm({ name: data.profile.name, email: data.profile.email });
      setEditingProfile(false);
      setProfileMessage('Profile updated');
    } catch (saveError) {
      setProfileMessage(saveError.message || 'Could not update your profile');
    } finally {
      setSavingProfile(false);
    }
  };

  return (
    <main className="settings-page">
      <header className="settings-heading">
        <div>
          <p>YOUR ACCOUNT</p>
          <h1>Settings & preferences</h1>
          <span>Manage your profile, appearance, and latest orders.</span>
        </div>
        {profile && (
          <div className="settings-heading-user" aria-label={`Signed in as ${profile.name}`}>
            <span className="settings-avatar">{profileInitials || <FiUser aria-hidden="true" />}</span>
            <span>{profile.name}</span>
          </div>
        )}
      </header>

      {error && <p className="settings-error" role="alert">{error}</p>}

      <div className="settings-grid">
        <section className="settings-section" aria-labelledby="settings-profile-title">
          <div className="settings-section-heading">
            <div>
              <span className="settings-section-icon"><FiUser aria-hidden="true" /></span>
              <div>
                <p>PERSONAL DETAILS</p>
              <h2 id="settings-profile-title">Profile</h2>
              </div>
            </div>
          </div>
          {!token ? (
            <div className="settings-signed-out">
              <span className="settings-avatar settings-avatar-large"><FiUser aria-hidden="true" /></span>
              <p>Sign in to see your profile and orders.</p>
              <Link className="settings-link-button" to="/login" state={{ from: '/settings' }}>
                Sign in <FiArrowRight aria-hidden="true" />
              </Link>
            </div>
          ) : loading ? (
            <p className="settings-loading" role="status">Loading your account…</p>
          ) : profile ? (
            editingProfile ? (
              <form className="settings-profile-form" onSubmit={saveProfile}>
                <label htmlFor="settings-name">
                  Full name
                  <input
                    id="settings-name"
                    value={profileForm.name}
                    onChange={(event) => setProfileForm((current) => ({ ...current, name: event.target.value }))}
                    maxLength="80"
                    required
                  />
                </label>
                <label htmlFor="settings-email">
                  Email address
                  <input
                    id="settings-email"
                    type="email"
                    value={profileForm.email}
                    onChange={(event) => setProfileForm((current) => ({ ...current, email: event.target.value }))}
                    maxLength="254"
                    required
                  />
                </label>
                <div className="settings-profile-actions">
                  <button type="submit" disabled={savingProfile}>
                    {savingProfile ? 'Saving…' : 'Save profile'}
                  </button>
                  <button type="button" onClick={() => {
                    setProfileForm({ name: profile.name, email: profile.email });
                    setEditingProfile(false);
                  }} disabled={savingProfile}>
                    Cancel
                  </button>
                </div>
              </form>
            ) : (
              <div className="settings-profile-content">
                <div className="settings-profile-summary">
                  <span className="settings-avatar settings-avatar-large">{profileInitials || <FiUser aria-hidden="true" />}</span>
                  <div>
                    <strong>{profile.name}</strong>
                    <span>Shopper account</span>
                  </div>
                </div>
                <dl className="settings-profile-details">
                  <div>
                    <dt><FiUser aria-hidden="true" /> Name</dt>
                    <dd>{profile.name}</dd>
                  </div>
                  <div>
                    <dt><FiMail aria-hidden="true" /> Email</dt>
                    <dd>{profile.email}</dd>
                  </div>
                  {profile.createdAt && (
                    <div>
                      <dt><FiCalendar aria-hidden="true" /> Member since</dt>
                      <dd>{new Date(profile.createdAt).toLocaleDateString(undefined, { year: 'numeric', month: 'long' })}</dd>
                    </div>
                  )}
                </dl>
                <button className="settings-outline-button" type="button" onClick={() => {
                  setProfileMessage('');
                  setEditingProfile(true);
                }}><FiEdit2 aria-hidden="true" /> Edit profile</button>
              </div>
            )
          ) : null}
          {profileMessage && <p className="settings-profile-message" role="status">{profileMessage}</p>}
          {token && (
            <button className="settings-signout" type="button" onClick={logout}>
              <FiLogOut aria-hidden="true" /> Sign out
            </button>
          )}
        </section>

        <section className="settings-section" aria-labelledby="settings-preferences-title">
          <div className="settings-section-heading">
            <div>
              <span className="settings-section-icon">{theme === 'light' ? <FiSun aria-hidden="true" /> : <FiMoon aria-hidden="true" />}</span>
              <div>
                <p>MAKE IT YOURS</p>
                <h2 id="settings-preferences-title">Appearance</h2>
              </div>
            </div>
          </div>
          <div className="settings-preference-row">
            <div>
              <strong>Color theme</strong>
              <span>{theme === 'light' ? 'A bright, warm look for daytime browsing.' : 'A softer look for low-light browsing.'}</span>
            </div>
            <button
              className="settings-theme-toggle"
              type="button"
              onClick={onThemeToggle}
              aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
            >
              {theme === 'light' ? <FiMoon aria-hidden="true" /> : <FiSun aria-hidden="true" />}
              <span>{theme === 'light' ? 'Dark mode' : 'Light mode'}</span>
            </button>
          </div>
          <div className="settings-theme-preview" data-theme-preview={theme}>
            <span className="settings-preview-swatch" />
            <span className="settings-preview-lines"><i /><i /></span>
            <span className="settings-preview-button" />
            <span className="settings-preview-caption">{theme === 'light' ? 'Warm light' : 'Soft dark'}</span>
          </div>
        </section>

        <section className="settings-section settings-orders" aria-labelledby="settings-orders-title">
          <div className="settings-section-heading settings-orders-heading">
            <div>
              <span className="settings-section-icon"><FiPackage aria-hidden="true" /></span>
              <div>
                <p>THE LATEST</p>
                <h2 id="settings-orders-title">In-progress orders</h2>
              </div>
            </div>
            <Link className="settings-all-orders" to="/myorders">All orders <FiArrowRight aria-hidden="true" /></Link>
          </div>
          {!token ? (
            <div className="settings-orders-empty">
              <span className="settings-empty-icon"><FiPackage aria-hidden="true" /></span>
              <div><strong>Your orders, all in one place</strong><p>Sign in to see order updates and delivery progress.</p></div>
              <Link to="/login" state={{ from: '/settings' }}>Sign in <FiArrowRight aria-hidden="true" /></Link>
            </div>
          ) : loading ? (
            <p className="settings-loading" role="status">Checking for order updates…</p>
          ) : orders.length ? (
            <div className="settings-order-list">
              {orders.map((order) => (
                <article className="settings-order" key={order._id}>
                  <span className="settings-order-icon"><FiPackage aria-hidden="true" /></span>
                  <div className="settings-order-main">
                    <strong>Order #{String(order._id).slice(-8).toUpperCase()}</strong>
                    <span>{order.products?.length || 0} items · PKR {order.totalPrice}</span>
                  </div>
                  <span className={`settings-order-status status-${String(order.status).toLowerCase()}`}>
                    {order.status}
                  </span>
                  <Link to="/myorders" aria-label="View all orders"><FiArrowRight aria-hidden="true" /></Link>
                </article>
              ))}
            </div>
          ) : (
            <div className="settings-orders-empty">
              <span className="settings-empty-icon"><FiPackage aria-hidden="true" /></span>
              <div><strong>All caught up</strong><p>No orders are currently being processed or shipped.</p></div>
              <Link to="/shop">Explore the shop <FiArrowRight aria-hidden="true" /></Link>
            </div>
          )}
        </section>
      </div>
    </main>
  );
};

export default SettingsPage;