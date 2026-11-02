import React, { useContext, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import './Css/loginsinup.css';
import { apiUrl } from '../api';
import { ShopContext } from '../context/ShopContext';

const LoginSinup = () => {
  const [state, setState] = useState('Login');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formData, setFormData] = useState({ username: '', email: '', password: '' });
  const navigate = useNavigate();
  const location = useLocation();
  const { syncCart } = useContext(ShopContext);

  const handleChange = (event) => {
    setFormData((current) => ({ ...current, [event.target.name]: event.target.value }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setIsSubmitting(true);

    try {
      const isSignup = state === 'Sign Up';
      const response = await fetch(apiUrl(`/${isSignup ? 'signup' : 'login'}`), {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(formData),
      });

      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.error || data.message || `${state} failed. Please try again.`);
      }

      localStorage.setItem('auth-token', data.token);
      try {
        await syncCart(data.token);
        toast.success(isSignup ? 'Your account is ready' : 'Welcome back');
      } catch (error) {
        console.error('Cart sync error:', error);
        toast.warning(`Signed in, but your cart could not sync: ${error.message}`);
      }
      const requestedPath = location.state?.from?.pathname || location.state?.from || '/';
      const destination = typeof requestedPath === 'string' &&
        requestedPath.startsWith('/') && !requestedPath.startsWith('//')
        ? requestedPath
        : '/';
      navigate(destination, { replace: true });
    } catch (error) {
      console.error(`${state} error:`, error);
      toast.error(error.message || 'Could not connect to the server');
    } finally {
      setIsSubmitting(false);
    }
  };

  const isSignup = state === 'Sign Up';

  return (
    <div className="LoginSinup">
      <form className="loginsinup-container" onSubmit={handleSubmit}>
        <h1>{state}</h1>

        <div className="loginsinup-fields">
          {isSignup && (
            <input
              name="username"
              value={formData.username}
              onChange={handleChange}
              type="text"
              placeholder="Your name"
              autoComplete="name"
              maxLength={80}
              required
            />
          )}

          <input
            name="email"
            value={formData.email}
            onChange={handleChange}
            type="email"
            placeholder="Email address"
            autoComplete="email"
            maxLength={254}
            required
          />

          <div className="password-field">
            <input
              name="password"
              value={formData.password}
              onChange={handleChange}
              type={showPassword ? 'text' : 'password'}
              placeholder="Password"
              autoComplete={isSignup ? 'new-password' : 'current-password'}
              minLength={isSignup ? 8 : undefined}
              required
            />
            <button
              type="button"
              className="toggle-password"
              onClick={() => setShowPassword((shown) => !shown)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              aria-pressed={showPassword}
            >
              {showPassword ? 'Hide' : 'Show'}
            </button>
          </div>
        </div>

        {isSignup && <p className="signup-password-hint">Use at least 8 characters for your password.</p>}

        <button className="loginsinup-submit" type="submit" disabled={isSubmitting}>
          {isSubmitting ? 'Please wait…' : 'Continue'}
        </button>

        <p className="loginsinup-login">
          {isSignup ? 'Already have an account? ' : 'New to Shopper? '}
          <button
            type="button"
            onClick={() => {
              setState(isSignup ? 'Login' : 'Sign Up');
              setFormData((current) => ({ ...current, password: '' }));
            }}
          >
            {isSignup ? 'Log in' : 'Create an account'}
          </button>
        </p>
      </form>
    </div>
  );
};

export default LoginSinup;
