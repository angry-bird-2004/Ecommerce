import React, { useContext, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ShopContext } from '../context/ShopContext';
import { apiUrl } from '../api';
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
        <p>ACCOUNT</p>
        <h1>Settings</h1>
      </header>

      {error && <p className="settings-error" role="alert">{error}</p>}

      <div className="settings-grid">
        <section className="settings-section" aria-labelledby="settings-profile-title">
          <div className="settings-section-heading">
            <div>
              <p>PERSONAL DETAILS</p>
              <h2 id="settings-profile-title">Profile</h2>
            </div>
          </div>
          {!token ? (
            <div className="settings-signed-out">
              <p>Sign in to see your profile and orders.</p>
              <Link to="/login" state={{ from: '/settings' }}>Sign in</Link>
            </div>
          ) : loading ? (
            <p role="status">Loading profile…</p>
          ) : profile ? (
            editingProfile ? (
              <form className="settings-profile-form" onSubmit={saveProfile}>
                <label htmlFor="settings-name">Name</label>
                <input
                  id="settings-name"
                  value={profileForm.name}
                  onChange={(event) => setProfileForm((current) => ({ ...current, name: event.target.value }))}
                  maxLength="80"
                  required
                />
                <label htmlFor="settings-email">Email</label>
                <input
                  id="settings-email"
                  type="email"
                  value={profileForm.email}
                  onChange={(event) => setProfileForm((current) => ({ ...current, email: event.target.value }))}
                  maxLength="254"
                  required
                />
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
              <>
                <dl className="settings-profile-details">
                  <div><dt>Name</dt><dd>{profile.name}</dd></div>
                  <div><dt>Email</dt><dd>{profile.email}</dd></div>
                  {profile.createdAt && (
                    <div><dt>Member since</dt><dd>{new Date(profile.createdAt).toLocaleDateString()}</dd></div>
                  )}
                </dl>
                <button className="settings-logout" type="button" onClick={() => {
                  setProfileMessage('');
                  setEditingProfile(true);
                }}>Edit profile</button>
              </>
            )
          ) : null}
          {profileMessage && <p className="settings-profile-message" role="status">{profileMessage}</p>}
          {token && <button className="settings-logout" type="button" onClick={logout}>Sign out</button>}
        </section>

        <section className="settings-section" aria-labelledby="settings-preferences-title">
          <div className="settings-section-heading">
            <div>
              <p>DISPLAY</p>
              <h2 id="settings-preferences-title">Appearance</h2>
            </div>
          </div>
          <div className="settings-preference-row">
            <div>
              <strong>Color theme</strong>
              <span>Currently using {theme} mode</span>
            </div>
            <button
              className="settings-theme-toggle"
              type="button"
              onClick={onThemeToggle}
              aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
            >
              {theme === 'light' ? 'Dark mode' : 'Light mode'}
            </button>
          </div>
        </section>

        <section className="settings-section settings-orders" aria-labelledby="settings-orders-title">
          <div className="settings-section-heading settings-orders-heading">
            <div>
              <p>ORDER STATUS</p>
              <h2 id="settings-orders-title">In-progress orders</h2>
            </div>
            <Link to="/myorders">All orders</Link>
          </div>
          {!token ? (
            <p className="settings-muted">Sign in to view your orders.</p>
          ) : loading ? (
            <p role="status">Loading orders…</p>
          ) : orders.length ? (
            <div className="settings-order-list">
              {orders.map((order) => (
                <article className="settings-order" key={order._id}>
                  <div className="settings-order-main">
                    <strong>Order #{String(order._id).slice(-8).toUpperCase()}</strong>
                    <span>{order.products?.length || 0} items · PKR {order.totalPrice}</span>
                  </div>
                  <span className={`settings-order-status status-${String(order.status).toLowerCase()}`}>
                    {order.status}
                  </span>
                </article>
              ))}
            </div>
          ) : (
            <p className="settings-muted">No orders are currently being processed or shipped.</p>
          )}
        </section>
      </div>
    </main>
  );
};

export default SettingsPage;