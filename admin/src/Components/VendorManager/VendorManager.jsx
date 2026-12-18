import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { adminFetch } from '../../api';
import './VendorManager.css';

const emptyVendor = {
  name: '',
  businessName: '',
  email: '',
  phone: '',
  address: '',
  notes: '',
  shippingLeadTime: '',
  otherDetails: '',
};

const request = async (path, options = {}) => {
  const response = await adminFetch(path, {
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    ...options,
  });
  const data = await response.json();
  if (!response.ok || !data.success) {
    throw new Error(data.message || `Request failed (${response.status})`);
  }
  return data;
};

const VendorManager = () => {
  const [vendors, setVendors] = useState([]);
  const [products, setProducts] = useState([]);
  const [vendorForm, setVendorForm] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [productError, setProductError] = useState('');

  const loadVendors = async () => {
    setLoading(true);
    setError('');
    try {
      const data = await request('/vendors');
      if (!Array.isArray(data.vendors)) throw new Error('Vendors response was not a list');
      setVendors(data.vendors);
    } catch (requestError) {
      console.error('Error fetching vendors:', requestError);
      setError(requestError.message || 'Could not load vendors');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadVendors();
  }, []);

  useEffect(() => {
    let active = true;
    adminFetch('/admin/products')
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok || !data.success || !Array.isArray(data.products)) {
          throw new Error(data.message || 'Could not load vendor products');
        }
        return data.products;
      })
      .then((loadedProducts) => {
        if (active) setProducts(loadedProducts);
      })
      .catch((requestError) => {
        console.error('Error fetching vendor products:', requestError);
        if (active) setProductError(requestError.message || 'Could not load vendor products');
      });

    return () => { active = false; };
  }, []);

  const saveVendor = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      const isEditing = Boolean(vendorForm.id);
      const data = await request(
        isEditing ? `/vendors/${vendorForm.id}` : '/vendors',
        {
          method: isEditing ? 'PUT' : 'POST',
          body: JSON.stringify({
            name: vendorForm.name,
            businessName: vendorForm.businessName,
            email: vendorForm.email,
            phone: vendorForm.phone,
            address: vendorForm.address,
            notes: vendorForm.notes,
            shippingLeadTime: vendorForm.shippingLeadTime,
            otherDetails: vendorForm.otherDetails,
          }),
        }
      );
      setVendors((current) => {
        const updated = current.some((vendor) => vendor.id === data.vendor.id)
          ? current.map((vendor) => vendor.id === data.vendor.id ? data.vendor : vendor)
          : [...current, data.vendor];
        return updated.sort((first, second) => first.name.localeCompare(second.name));
      });
      setVendorForm(null);
      setSuccess(isEditing ? 'Vendor details saved' : 'Vendor added');
    } catch (requestError) {
      console.error('Error saving vendor:', requestError);
      setError(requestError.message || 'Could not save vendor');
    } finally {
      setSaving(false);
    }
  };

  const deleteVendor = async (vendor) => {
    if (vendor.productCount > 0) return;
    if (!window.confirm(`Delete "${vendor.name}"?`)) return;

    setSaving(true);
    setError('');
    setSuccess('');
    try {
      await request(`/vendors/${vendor.id}`, { method: 'DELETE' });
      setVendors((current) => current.filter((entry) => entry.id !== vendor.id));
      setSuccess('Vendor deleted');
    } catch (requestError) {
      console.error('Error deleting vendor:', requestError);
      setError(requestError.message || 'Could not delete vendor');
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="vendor-manager">
      <header className="vendor-manager-header">
        <div>
          <h1>Vendors</h1>
          <p>Keep supplier contact details in one place and assign vendors to products.</p>
        </div>
        {!vendorForm && (
          <button type="button" className="vendor-primary-button" onClick={() => setVendorForm({ ...emptyVendor })}>
            Add vendor
          </button>
        )}
      </header>

      {error && <p className="vendor-manager-error" role="alert">{error}</p>}
      {success && <p className="vendor-manager-success" role="status">{success}</p>}
      {productError && <p className="vendor-manager-error" role="alert">
        Vendor product details could not be loaded: {productError}
      </p>}

      {vendorForm && (
        <form className="vendor-form" onSubmit={saveVendor}>
          <div className="vendor-form-heading">
            <h2>{vendorForm.id ? 'Edit vendor' : 'New vendor'}</h2>
            <p>Vendor contact information is only available in the admin panel.</p>
          </div>
          <div className="vendor-form-grid">
            <label>
              Contact name
              <input
                autoFocus
                value={vendorForm.name}
                onChange={(event) => setVendorForm({ ...vendorForm, name: event.target.value })}
                maxLength="120"
                required
              />
            </label>
            <label>
              Business name <span>Optional</span>
              <input
                value={vendorForm.businessName}
                onChange={(event) => setVendorForm({ ...vendorForm, businessName: event.target.value })}
                maxLength="120"
              />
            </label>
            <label>
              Email <span>Optional</span>
              <input
                type="email"
                value={vendorForm.email}
                onChange={(event) => setVendorForm({ ...vendorForm, email: event.target.value })}
                maxLength="254"
              />
            </label>
            <label>
              Phone <span>Optional</span>
              <input
                type="tel"
                value={vendorForm.phone}
                onChange={(event) => setVendorForm({ ...vendorForm, phone: event.target.value })}
                maxLength="40"
              />
            </label>
            <label className="vendor-form-wide">
              Address <span>Optional</span>
              <textarea
                value={vendorForm.address}
                onChange={(event) => setVendorForm({ ...vendorForm, address: event.target.value })}
                maxLength="500"
                rows="2"
              />
            </label>
            <label className="vendor-form-wide">
              Shipping / lead time <span>Optional</span>
              <input
                value={vendorForm.shippingLeadTime}
                onChange={(event) => setVendorForm({ ...vendorForm, shippingLeadTime: event.target.value })}
                maxLength="120"
                placeholder="e.g. 3–5 business days"
              />
            </label>
            <label className="vendor-form-wide">
              Other details <span>Optional</span>
              <textarea
                value={vendorForm.otherDetails}
                onChange={(event) => setVendorForm({ ...vendorForm, otherDetails: event.target.value })}
                maxLength="1000"
                rows="2"
                placeholder="Tax ID, payment terms, or other vendor information"
              />
            </label>
            <label className="vendor-form-wide">
              Internal notes <span>Optional</span>
              <textarea
                value={vendorForm.notes}
                onChange={(event) => setVendorForm({ ...vendorForm, notes: event.target.value })}
                maxLength="1000"
                rows="3"
              />
            </label>
          </div>
          <div className="vendor-form-actions">
            <button type="button" onClick={() => setVendorForm(null)} disabled={saving}>Cancel</button>
            <button type="submit" className="vendor-primary-button" disabled={saving}>
              {saving ? 'Saving…' : vendorForm.id ? 'Save changes' : 'Add vendor'}
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <p className="vendor-manager-message">Loading vendors…</p>
      ) : vendors.length ? (
        <div className="vendor-list">
          {vendors.map((vendor) => (
            <article className="vendor-card" key={vendor.id}>
              <div className="vendor-card-content">
                <div className="vendor-card-title">
                  <div>
                    <h2>{vendor.name}</h2>
                    {vendor.businessName && <p>{vendor.businessName}</p>}
                    <p className="vendor-card-id">Vendor ID: {vendor.id}</p>
                  </div>
                  <span>{vendor.productCount} {vendor.productCount === 1 ? 'product' : 'products'}</span>
                </div>
                <div className="vendor-contact-grid">
                  {vendor.email && <p><strong>Email</strong><a href={`mailto:${vendor.email}`}>{vendor.email}</a></p>}
                  {vendor.phone && <p><strong>Phone</strong><a href={`tel:${vendor.phone}`}>{vendor.phone}</a></p>}
                  {vendor.address && <p><strong>Address</strong><span>{vendor.address}</span></p>}
                  {vendor.shippingLeadTime && <p><strong>Shipping / lead time</strong><span>{vendor.shippingLeadTime}</span></p>}
                  {vendor.otherDetails && <p><strong>Other details</strong><span>{vendor.otherDetails}</span></p>}
                  {vendor.notes && <p><strong>Notes</strong><span>{vendor.notes}</span></p>}
                </div>
                {!vendor.email && !vendor.phone && !vendor.address && !vendor.notes &&
                  !vendor.shippingLeadTime && !vendor.otherDetails && (
                  <p className="vendor-card-empty">No contact details added.</p>
                )}
                {products.some((product) => String(product.vendorId || '') === vendor.id) && (
                  <details className="vendor-product-details">
                    <summary>
                      Product prices and expiry ({products.filter((product) => String(product.vendorId || '') === vendor.id).length})
                    </summary>
                    <div className="vendor-products-list">
                      {products
                        .filter((product) => String(product.vendorId || '') === vendor.id)
                        .map((product) => (
                          <div className="vendor-product-row" key={product.id}>
                            <div>
                              <strong>{product.name}</strong>
                              <span>{product.category_name || product.category}</span>
                              <Link to={`/listproduct?vendor=${encodeURIComponent(vendor.id)}&search=${product.id}`}>
                                Manage product ID {product.id}
                              </Link>
                            </div>
                            <span>Vendor price: {product.vendorCost == null ? '—' : `PKR ${product.vendorCost}`}</span>
                            <span>Market: PKR {product.old_price}</span>
                            <span>Selling: PKR {product.new_price}</span>
                            <span>Expiry: {product.expiryDate || '—'}</span>
                          </div>
                        ))}
                    </div>
                  </details>
                )}
                <div className="vendor-product-links">
                  <Link to={`/addproduct?vendor=${encodeURIComponent(vendor.id)}`}>Add product for this vendor</Link>
                  <Link to={`/listproduct?vendor=${encodeURIComponent(vendor.id)}`}>Manage products</Link>
                </div>
              </div>
              <div className="vendor-card-actions">
                <button
                  type="button"
                  onClick={() => {
                    setSuccess('');
                    setVendorForm({ ...vendor });
                  }}
                  disabled={saving}
                >
                  Edit
                </button>
                <button
                  type="button"
                  className="vendor-delete-button"
                  onClick={() => deleteVendor(vendor)}
                  disabled={saving || vendor.productCount > 0}
                  title={vendor.productCount > 0 ? 'Reassign or remove this vendor’s products first' : undefined}
                >
                  Delete
                </button>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="vendor-manager-empty">
          <h2>No vendors yet</h2>
          <p>Add a vendor to assign them to products and filter your catalog.</p>
          {!vendorForm && (
            <button type="button" className="vendor-primary-button" onClick={() => setVendorForm({ ...emptyVendor })}>
              Add your first vendor
            </button>
          )}
        </div>
      )}
    </main>
  );
};

export default VendorManager;
