import React, { useContext, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ShopContext } from '../context/ShopContext';
import { apiUrl } from '../api';
import { FiArrowRight, FiCalendar, FiEdit2, FiLogOut, FiMail, FiMoon, FiPackage, FiSun, FiUser } from 'react-icons/fi';
import './Css/settings.css';

const activeStatuses = new Set(['pending', 'confirmed', 'processing', 'shipped']);

const SettingsPage = ({ theme, onThemeToggle }) => {
  const [profile, setProfile] = useState(null);
  const [profileForm, setProfileForm] = useState({ name: '', username: '', email: '' });
  const [editingProfile, setEditingProfile] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMessage, setProfileMessage] = useState('');
  const [emailOtp, setEmailOtp] = useState('');
  const [otpSentTo, setOtpSentTo] = useState('');
  const [requestingEmailOtp, setRequestingEmailOtp] = useState(false);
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
        setProfileForm({
          name: profileData.profile.name,
          username: profileData.profile.username || '',
          email: profileData.profile.email,
        });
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
    // const emailChanged = profileForm.email.trim().toLowerCase() !== profile.email;
    // if (emailChanged && otpSentTo !== profileForm.email.trim().toLowerCase()) {
    //   setProfileMessage('Request a verification code for your new email address before saving.');
    //   return;
    // }
    // if (emailChanged && !/^\d{6}$/.test(emailOtp)) {
    //   setProfileMessage('Enter the six-digit verification code sent to your new email.');
    //   return;
    // }
    setSavingProfile(true);
    try {
      const response = await fetch(apiUrl('/profile'), {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'auth-token': token,
        },
        // body: JSON.stringify({ ...profileForm, otp: emailChanged ? emailOtp : undefined }),
        body: JSON.stringify({ 
          name: profileForm.name, 
          username: profileForm.username 
        }),
      });
      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.message || 'Could not update your profile');
      }
      setProfile(data.profile);
      setProfileForm({
        name: data.profile.name,
        username: data.profile.username || '',
        email: data.profile.email,
      });
      setEditingProfile(false);
      setEmailOtp('');
      setOtpSentTo('');
      setProfileMessage('Profile updated');
    } catch (saveError) {
      setProfileMessage(saveError.message || 'Could not update your profile');
    } finally {
      setSavingProfile(false);
    }
  };

  const requestEmailOtp = async () => {
    setProfileMessage('');
    setRequestingEmailOtp(true);
    try {
      const email = profileForm.email.trim().toLowerCase();
      const response = await fetch(apiUrl('/profile/email-otp'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'auth-token': token,
        },
        body: JSON.stringify({ email }),
      });
      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.message || 'Could not send a verification code');
      }
      setOtpSentTo(email);
      setEmailOtp('');
      setProfileMessage(data.message);
    } catch (requestError) {
      setOtpSentTo('');
      setProfileMessage(requestError.message || 'Could not send a verification code');
    } finally {
      setRequestingEmailOtp(false);
    }
  };

  const nameChangeLocked = profile?.nameChangeAllowed === false;
  const usernameChangeLocked = profile?.usernameChangeAllowed === false;
  const emailChangeLocked = profile?.emailChangeAllowed === false;
  const emailChanged = profileForm.email.trim().toLowerCase() !== profile?.email;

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
                    disabled={nameChangeLocked}
                    required
                  />
                  <span className="settings-profile-hint">
                    {nameChangeLocked
                      ? `You can change your name again on ${new Date(profile.nameChangeAvailableAt).toLocaleDateString()}.`
                      : 'Your name can be changed once every 24 hours.'}
                  </span>
                </label>
                <label htmlFor="settings-username">
                  Username
                  <input
                    id="settings-username"
                    value={profileForm.username}
                    onChange={(event) => setProfileForm((current) => ({
                      ...current,
                      username: event.target.value,
                    }))}
                    minLength="3"
                    maxLength="30"
                    pattern="[A-Za-z0-9._]{3,30}"
                    title="Use 3–30 letters, numbers, dots, or underscores."
                    disabled={usernameChangeLocked}
                    required
                  />
                  <span className="settings-profile-hint">
                    {usernameChangeLocked
                      ? `You can change your username again on ${new Date(profile.usernameChangeAvailableAt).toLocaleDateString()}.`
                      : 'Your username must be unique and can be changed once every 7 days.'}
                  </span>
                </label>
                <label htmlFor="settings-email">
                  Email address
                  <input
                    id="settings-email"
                    type="email"
                    value={profileForm.email}
                    // onChange={(event) => {
                    //   const email = event.target.value;
                    //   setProfileForm((current) => ({ ...current, email }));
                    //   if (email.trim().toLowerCase() !== otpSentTo) {
                    //     setOtpSentTo('');
                    //     setEmailOtp('');
                    //   }
                    // }}
                    maxLength="254"
                    // disabled={emailChangeLocked}
                    disabled={true}
                    required
                  />
                </label>
                {/* {emailChangeLocked ? (
                  <span className="settings-profile-hint">
                    You can change your email again on {new Date(profile.emailChangeAvailableAt).toLocaleDateString()}.
                  </span>
                ) : emailChanged ? (
                  <div className="settings-email-verification">
                    <button
                      type="button"
                      onClick={requestEmailOtp}
                      disabled={requestingEmailOtp || !profileForm.email.trim()}
                    >
                      {requestingEmailOtp ? 'Sending…' : otpSentTo === profileForm.email.trim().toLowerCase()
                        ? 'Send another code' : 'Send verification code'}
                    </button>
                    {otpSentTo === profileForm.email.trim().toLowerCase() && (
                      <label htmlFor="settings-email-otp">
                        Verification code
                        <input
                          id="settings-email-otp"
                          inputMode="numeric"
                          autoComplete="one-time-code"
                          pattern="[0-9]{6}"
                          maxLength="6"
                          value={emailOtp}
                          onChange={(event) => setEmailOtp(event.target.value.replace(/\D/g, '').slice(0, 6))}
                          required
                        />
                        <span className="settings-profile-hint">The code expires in 10 minutes.</span>
                      </label>
                    )}
                  </div>
                ) : null} */}
                <span className="settings-profile-hint">
                  Email address cannot be edited.
                </span>
                <div className="settings-profile-actions">
                  <button type="submit" disabled={savingProfile}>
                    {savingProfile ? 'Saving…' : 'Save profile'}
                  </button>
                  <button type="button" onClick={() => {
                    setProfileForm({
                      name: profile.name,
                      username: profile.username || '',
                      email: profile.email,
                    });
                    setEditingProfile(false);
                    setEmailOtp('');
                    setOtpSentTo('');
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
                    <span>{profile.username ? `@${profile.username}` : 'Username not set'}</span>
                  </div>
                </div>
                <dl className="settings-profile-details">
                  <div>
                    <dt><FiUser aria-hidden="true" /> Name</dt>
                    <dd>{profile.name}</dd>
                  </div>
                  <div>
                    <dt><FiUser aria-hidden="true" /> Username</dt>
                    <dd>{profile.username ? `@${profile.username}` : 'Not set'}</dd>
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