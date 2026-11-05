import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import './Css/loginsinup.css';
import { apiUrl } from '../api';

const ResetPassword = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const token = new URLSearchParams(location.search).get('token') || '';
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    localStorage.removeItem('auth-token');
  }, []);

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (password !== confirmPassword) {
      toast.error('Password and confirm password must match.');
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await fetch(apiUrl('/auth/password-reset/confirm'), {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ token, password }),
      });
      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.error || 'Could not reset your password.');
      }

      toast.success(data.message || 'Your password has been updated. You can now log in.');
      navigate('/login', { replace: true });
    } catch (error) {
      console.error('Password reset error:', error);
      toast.error(error.message || 'Could not reset your password.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!token) {
    return (
      <div className="LoginSinup">
        <div className="loginsinup-container">
          <h1>Invalid reset link</h1>
          <p>Request a new password reset link and try again.</p>
          <button type="button" onClick={() => navigate('/login', { replace: true })}>
            Back to login
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="LoginSinup">
      <form className="loginsinup-container" onSubmit={handleSubmit}>
        <h1>Set a new password</h1>
        <div className="loginsinup-fields">
          <input
            name="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            type="password"
            placeholder="New password"
            autoComplete="new-password"
            minLength={8}
            maxLength={72}
            required
          />
          <input
            name="confirmPassword"
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
            type="password"
            placeholder="Confirm new password"
            autoComplete="new-password"
            minLength={8}
            maxLength={72}
            required
          />
        </div>
        <p className="signup-password-hint">Use at least 8 characters. Passwords must not exceed 72 bytes.</p>
        <button className="loginsinup-submit" type="submit" disabled={isSubmitting}>
          {isSubmitting ? 'Please wait…' : 'Set password'}
        </button>
      </form>
    </div>
  );
};

export default ResetPassword;
