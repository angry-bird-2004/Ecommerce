import React, { useCallback, useEffect, useState } from 'react';
import './StoreSettings.css';
import { adminFetch, apiUrl } from '../../api';

const initialSettings = {
  shippingFee: '0',
  freeShippingThreshold: '0',
  orderDiscountPercent: '0',
};

const readSettingsResponse = async (response) => {
  const data = await response.json();
  if (!response.ok || !data.success || !data.settings) {
    throw new Error(data.message || `Request failed (${response.status})`);
  }
  return data.settings;
};

const StoreSettings = () => {
  const [settings, setSettings] = useState(initialSettings);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const loadSettings = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const saved = await readSettingsResponse(await fetch(apiUrl('/store-settings')));
      setSettings({
        shippingFee: String(saved.shippingFee),
        freeShippingThreshold: String(saved.freeShippingThreshold),
        orderDiscountPercent: String(saved.orderDiscountPercent),
      });
    } catch (requestError) {
      console.error('Error loading store settings:', requestError);
      setError(requestError.message || 'Could not load store settings');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const handleChange = (event) => {
    setSettings((current) => ({ ...current, [event.target.name]: event.target.value }));
    setSuccess('');
  };

  const saveSettings = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      const response = await adminFetch('/store-settings', {
        method: 'PUT',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({
          shippingFee: Number(settings.shippingFee),
          freeShippingThreshold: Number(settings.freeShippingThreshold),
          orderDiscountPercent: Number(settings.orderDiscountPercent),
        }),
      });
      const saved = await readSettingsResponse(response);
      setSettings({
        shippingFee: String(saved.shippingFee),
        freeShippingThreshold: String(saved.freeShippingThreshold),
        orderDiscountPercent: String(saved.orderDiscountPercent),
      });
      setSuccess('Shipping and discount settings saved.');
    } catch (requestError) {
      console.error('Error saving store settings:', requestError);
      setError(requestError.message || 'Could not save store settings');
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="store-settings">
      <header className="store-settings-header">
        <p>STORE CONFIGURATION</p>
        <h1>Shipping &amp; discounts</h1>
        <span>Set delivery charges and a discount applied automatically to every order.</span>
      </header>

      {error && (
        <div className="store-settings-message error" role="alert">
          <span>{error}</span>
          <button type="button" onClick={loadSettings} disabled={loading || saving}>Retry</button>
        </div>
      )}
      {success && <p className="store-settings-message success" role="status">{success}</p>}

      <form className="store-settings-form" onSubmit={saveSettings}>
        <section>
          <div className="store-settings-section-heading">
            <h2>Shipping</h2>
            <p>Customers see the shipping cost and any free-shipping offer before placing an order.</p>
          </div>
          <div className="store-settings-fields">
            <label>
              Shipping fee (PKR)
              <input
                type="number"
                name="shippingFee"
                min="0"
                step="0.01"
                value={settings.shippingFee}
                onChange={handleChange}
                required
                disabled={loading || Boolean(error)}
              />
              <span>Set to 0 for free shipping on all orders.</span>
            </label>
            <label>
              Free shipping minimum (PKR)
              <input
                type="number"
                name="freeShippingThreshold"
                min="0"
                step="0.01"
                value={settings.freeShippingThreshold}
                onChange={handleChange}
                required
                disabled={loading || Boolean(error)}
              />
              <span>Set to 0 to disable the offer. The minimum uses the product subtotal after product discounts.</span>
            </label>
          </div>
        </section>

        <section>
          <div className="store-settings-section-heading">
            <h2>Order-wide discount</h2>
            <p>Applied to the discounted product subtotal. Product-specific sales can be set while adding or editing a product.</p>
          </div>
          <label className="store-settings-discount">
            Order discount (%)
            <input
              type="number"
              name="orderDiscountPercent"
              min="0"
              max="100"
              step="0.01"
              value={settings.orderDiscountPercent}
              onChange={handleChange}
              required
              disabled={loading || Boolean(error)}
            />
            <span>Set to 0 to turn off the order-wide discount.</span>
          </label>
        </section>

        <button type="submit" disabled={loading || saving || Boolean(error)}>
          {loading ? 'Loading settings…' : saving ? 'Saving…' : 'Save settings'}
        </button>
      </form>
    </main>
  );
};

export default StoreSettings;
