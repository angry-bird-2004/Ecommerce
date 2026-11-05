import React, { useEffect, useRef, useState } from 'react';

let googleScriptPromise;

const hasGoogleIdentityApi = (google) =>
  typeof google?.accounts?.id?.initialize === 'function' &&
  typeof google?.accounts?.id?.renderButton === 'function';

const loadGoogleIdentity = () => {
  if (hasGoogleIdentityApi(window.google)) {
    return Promise.resolve(window.google);
  }
  if (googleScriptPromise) {
    return googleScriptPromise;
  }

  googleScriptPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () => {
      if (hasGoogleIdentityApi(window.google)) {
        resolve(window.google);
      } else {
        googleScriptPromise = null;
        reject(new Error('Google sign-in could not be initialized.'));
      }
    };
    script.onerror = () => {
      googleScriptPromise = null;
      reject(new Error('Could not load Google sign-in. Please try again.'));
    };
    document.head.appendChild(script);
  });

  return googleScriptPromise;
};

const GoogleSignInButton = ({ onCredential }) => {
  const buttonRef = useRef(null);
  const credentialHandler = useRef(onCredential);
  const [loadError, setLoadError] = useState('');
  const clientId = process.env.REACT_APP_GOOGLE_CLIENT_ID;

  useEffect(() => {
    credentialHandler.current = onCredential;
  }, [onCredential]);

  useEffect(() => {
    let active = true;
    const buttonElement = buttonRef.current;
    if (!clientId) {
      setLoadError('Google sign-in is not configured yet.');
      return () => {
        active = false;
      };
    }

    loadGoogleIdentity()
      .then((google) => {
        if (!active || !buttonElement) {
          return;
        }
        setLoadError('');
        google.accounts.id.initialize({
          client_id: clientId,
          callback: (response) => {
            if (response.credential) {
              credentialHandler.current(response.credential);
            }
          },
          auto_select: false,
        });
        google.accounts.id.renderButton(buttonElement, {
          theme: 'outline',
          size: 'large',
          text: 'continue_with',
          shape: 'rectangular',
          width: buttonElement.clientWidth,
        });
      })
      .catch(() => {
        if (active) {
          setLoadError('Google sign-in is unavailable. Please try again later.');
        }
      });

    return () => {
      active = false;
      buttonElement?.replaceChildren();
    };
  }, [clientId]);

  return (
    <div className="google-signin">
      {clientId && <div ref={buttonRef} className="google-signin-button" />}
      {loadError && <p className="google-signin-message" role="status">{loadError}</p>}
    </div>
  );
};

export default GoogleSignInButton;