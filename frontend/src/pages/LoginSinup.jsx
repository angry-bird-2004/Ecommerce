import React, { useContext, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import './Css/loginsinup.css';
import { apiUrl } from '../api';
import { ShopContext } from '../context/ShopContext';
import GoogleSignInButton from '../components/GoogleSignInButton';

const LoginSinup = () => {
  const location = useLocation();
  const [state, setState] = useState(location.state?.mode === 'Sign Up' ? 'Sign Up' : 'Login');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formData, setFormData] = useState(() => ({
    name: location.state?.signupData?.name || '',
    username: location.state?.signupData?.username || '',
    email: location.state?.signupData?.email || '',
    password: location.state?.signupData?.password || '',
    confirmPassword: location.state?.signupData?.confirmPassword || '',
  }));
  const navigate = useNavigate();
  const { clearCart, syncCart } = useContext(ShopContext);

  const startNewAuthentication = () => {
    const isSwitchingAccount = Boolean(localStorage.getItem('auth-token'));
    if (isSwitchingAccount) {
      localStorage.removeItem('auth-token');
      clearCart();
    }
    return isSwitchingAccount;
  };

  const handleChange = (event) => {
    setFormData((current) => ({ ...current, [event.target.name]: event.target.value }));
  };

  const finishAuthentication = async (token, successMessage, mergeGuestCart = true) => {
    localStorage.setItem('auth-token', token);
    try {
      if (mergeGuestCart) {
        await syncCart(token);
      } else {
        await syncCart(token, {});
      }
      toast.success(successMessage);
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
  };
  const handleGoogleCredential = async (credential) => {
    if (isSubmitting) {
      return;
    }
    const isSwitchingAccount = startNewAuthentication();
    setIsSubmitting(true);
    try {
      const response = await fetch(apiUrl('/auth/google'), {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ credential }),
      });
      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.error || 'Google sign-in failed. Please try again.');
      }
      await finishAuthentication(
        data.token,
        data.isNewUser ? 'Your account is ready' : 'Welcome back',
        !isSwitchingAccount,
      );
    } catch (error) {
      console.error('Google sign-in error:', error);
      toast.error(error.message || 'Google sign-in failed. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleForgotPassword = async () => {
    const email = formData.email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      toast.error('Enter your email address first.');
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await fetch(apiUrl('/auth/password-reset/request'), {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ email }),
      });
      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.error || 'Could not request a password reset.');
      }
      toast.success(data.message || 'If an account exists for that email, a password reset link will be sent.');
    } catch (error) {
      console.error('Password reset request error:', error);
      toast.error(error.message || 'Could not request a password reset.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setIsSubmitting(true);

    try {
      const isSignup = state === 'Sign Up';
      if (isSignup && formData.password !== formData.confirmPassword) {
        throw new Error('Password and confirm password must match.');
      }
      const isSwitchingAccount = startNewAuthentication();
      const endpoint = isSignup ? 'send-signup-otp' : 'login';
      const response = await fetch(apiUrl(`/${endpoint}`), {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(isSignup
          ? { email: formData.email, username: formData.username }
          : { email: formData.email, password: formData.password }),
      });

      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.error || data.message || `${state} failed. Please try again.`);
      }

      if (isSignup) {
        navigate('/verify-email', {
          state: {
            signupData: formData,
            expiresAt: Date.now() + 10 * 60 * 1000,
            from: location.state?.from,
          },
        });
        toast.success(data.message || 'Check your email for a verification code');
        return;
      }

      await finishAuthentication(data.token, 'Welcome back', !isSwitchingAccount);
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
            <>
              <input
                name="name"
                value={formData.name}
                onChange={handleChange}
                type="text"
                placeholder="Full name"
                autoComplete="name"
                maxLength={80}
                required
              />
              <input
                name="username"
                value={formData.username}
                onChange={handleChange}
                type="text"
                placeholder="Username (unique)"
                autoComplete="username"
                minLength={3}
                maxLength={30}
                pattern="[A-Za-z0-9._]{3,30}"
                title="Use 3–30 letters, numbers, dots, or underscores."
                required
              />
            </>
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
                maxLength={isSignup ? 72 : undefined}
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
          {!isSignup && (
            <button
              type="button"
              className="forgot-password"
              onClick={handleForgotPassword}
              disabled={isSubmitting}
            >
              Forgot password?
            </button>
          )}
          {isSignup && (
            <div className="password-field">
              <input
                name="confirmPassword"
                value={formData.confirmPassword}
                onChange={handleChange}
                type={showConfirmPassword ? 'text' : 'password'}
                placeholder="Confirm password"
                autoComplete="new-password"
                minLength={8}
                maxLength={72}
                required
              />
              <button
                type="button"
                className="toggle-password"
                onClick={() => setShowConfirmPassword((shown) => !shown)}
                aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                aria-pressed={showConfirmPassword}
              >
                {showConfirmPassword ? 'Hide' : 'Show'}
              </button>
            </div>
          )}
        </div>

        {isSignup && (
          <p className="signup-password-hint">Use at least 8 characters. Passwords must not exceed 72 bytes.</p>
        )}

        <button className="loginsinup-submit" type="submit" disabled={isSubmitting}>
          {isSubmitting ? 'Please wait…' : 'Continue'}
        </button>

        <div className="google-signin-divider"><span>or</span></div>
        <GoogleSignInButton onCredential={handleGoogleCredential} />
        
        <p className="loginsinup-login">
          {isSignup ? 'Already have an account? ' : 'New to Matrix? '}
          <button
            type="button"
            onClick={() => {
              setState(isSignup ? 'Login' : 'Sign Up');
              setFormData((current) => ({
                ...current,
                password: '',
                confirmPassword: '',
              }));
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
