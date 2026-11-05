import React, { useContext, useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import './Css/loginsinup.css';
import { apiUrl } from '../api';
import { ShopContext } from '../context/ShopContext';

const VerifyEmail = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { syncCart } = useContext(ShopContext);
  const signupData = location.state?.signupData;
  const [verificationCode, setVerificationCode] = useState('');
  const [codeExpiresAt, setCodeExpiresAt] = useState(location.state?.expiresAt || null);
  const [secondsRemaining, setSecondsRemaining] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!signupData) {
      navigate('/login', { replace: true });
      return undefined;
    }

    if (!codeExpiresAt) {
      setSecondsRemaining(0);
      return undefined;
    }

    const updateCountdown = () => {
      setSecondsRemaining(Math.max(0, Math.ceil((codeExpiresAt - Date.now()) / 1000)));
    };
    updateCountdown();
    const intervalId = setInterval(updateCountdown, 1000);
    return () => clearInterval(intervalId);
  }, [codeExpiresAt, navigate, signupData]);

  const finishAuthentication = async (token) => {
    localStorage.setItem('auth-token', token);
    try {
      await syncCart(token);
      toast.success('Your account is ready');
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

  const handleSubmit = async (event) => {
    event.preventDefault();
    setIsSubmitting(true);
    try {
      const response = await fetch(apiUrl('/signup'), {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ ...signupData, otp: verificationCode }),
      });
      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.error || data.message || 'Could not verify your email');
      }
      await finishAuthentication(data.token);
    } catch (error) {
      console.error('Email verification error:', error);
      toast.error(error.message || 'Could not connect to the server');
    } finally {
      setIsSubmitting(false);
    }
  };

  const resendCode = async () => {
    setIsSubmitting(true);
    try {
      const response = await fetch(apiUrl('/send-signup-otp'), {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ email: signupData.email, username: signupData.username }),
      });
      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.error || 'Could not resend verification code');
      }
      setVerificationCode('');
      setCodeExpiresAt(Date.now() + 10 * 60 * 1000);
      toast.success(data.message || 'A new verification code was sent');
    } catch (error) {
      toast.error(error.message || 'Could not resend verification code');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!signupData) {
    return null;
  }

  return (
    <div className="LoginSinup">
      <form className="loginsinup-container" onSubmit={handleSubmit}>
        <h1>Verify your email</h1>
        <div className="loginsinup-fields">
          <p className="signup-verification-message">
            If your signup details are eligible, a six-digit code will be sent to{' '}
            <strong>{signupData.email}</strong>.{' '}If a code was sent, it {secondsRemaining > 0
              ? `expires in ${secondsRemaining} seconds`
              : 'may have expired'}.
          </p>
          <input
            name="verificationCode"
            value={verificationCode}
            onChange={(event) => setVerificationCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            placeholder="6-digit verification code"
            pattern="[0-9]{6}"
            maxLength={6}
            required
          />
        </div>
        <button className="loginsinup-submit" type="submit" disabled={isSubmitting || secondsRemaining === 0}>
          {isSubmitting ? 'Please wait…' : 'Verify email and create account'}
        </button>
        <button className="resend-verification" type="button" disabled={isSubmitting} onClick={resendCode}>
          Resend verification code
        </button>
        <p className="loginsinup-login">
          Wrong email? <button
            type="button"
            onClick={() => navigate('/login', {
              state: {
                mode: 'Sign Up',
                signupData,
                from: location.state?.from,
              },
            })}
          >Back to sign up</button>
        </p>
      </form>
    </div>
  );
};

export default VerifyEmail;