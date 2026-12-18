import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { FiAlertTriangle, FiBox, FiLayers, FiPlus, FiRefreshCw, FiSettings, FiShoppingBag, FiTruck, FiUsers } from 'react-icons/fi';
import { adminFetch } from '../../api';
import {
  EXPIRY_ALERT_DAYS,
  getProductStock,
  hasExpiryAlert,
  LOW_STOCK_THRESHOLD,
} from '../../utils/inventory';
import './AdminDashboard.css';

const readJson = async (response, label) => {
  const data = await response.json();
  if (!response.ok || data.success === false) {
    throw new Error(data.message || `Could not load ${label}`);
  }
  return data;
};

const formatDate = (value) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? 'Date unavailable'
    : date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
};

const AdminDashboard = () => {
  const [overview, setOverview] = useState({
    products: null,
    vendors: null,
    categories: null,
    orders: null,
  });
  const [loading, setLoading] = useState(true);
  const [errors, setErrors] = useState([]);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    const resources = [
      {
        key: 'products',
        label: 'products',
        request: adminFetch('/admin/products')
          .then((response) => readJson(response, 'products'))
          .then((data) => data.products),
      },
      {
        key: 'vendors',
        label: 'vendors',
        request: adminFetch('/vendors')
          .then((response) => readJson(response, 'vendors'))
          .then((data) => data.vendors),
      },
      {
        key: 'categories',
        label: 'categories',
        request: adminFetch('/categories')
          .then((response) => readJson(response, 'categories'))
          .then((data) => data.categories),
      },
      {
        key: 'orders',
        label: 'orders',
        request: adminFetch('/allorders')
          .then((response) => readJson(response, 'orders'))
          .then((data) => Array.isArray(data) ? data : data.orders),
      },
    ];

    const results = await Promise.allSettled(resources.map(({ request }) => request));
    const updates = {};
    const nextErrors = [];
    results.forEach((result, index) => {
      const resource = resources[index];
      if (result.status === 'fulfilled' && Array.isArray(result.value)) {
        updates[resource.key] = result.value;
      } else {
        nextErrors.push(`${resource.label}: ${
          result.status === 'rejected'
            ? result.reason?.message || `Could not load ${resource.label}`
            : 'Unexpected response'
        }`);
      }
    });

    setOverview((current) => ({ ...current, ...updates }));
    setErrors(nextErrors);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const metrics = useMemo(() => {
    const products = overview.products || [];
    const activeProducts = products.filter((product) => product.available !== false);
    const orders = overview.orders || [];
    const openOrders = orders.filter((order) =>
      ['Pending', 'Confirmed', 'Processing', 'Shipped'].includes(order.status)
    );
    return {
      productCount: overview.products?.length,
      activeProductCount: overview.products ? activeProducts.length : undefined,
      vendorCount: overview.vendors?.length,
      categoryCount: overview.categories?.length,
      openOrderCount: overview.orders ? openOrders.length : undefined,
      pendingOrderCount: overview.orders
        ? orders.filter((order) => order.status === 'Pending').length
        : undefined,
      outOfStock: overview.products
        ? activeProducts.filter((product) => getProductStock(product) === 0)
        : null,
      lowStock: overview.products ? activeProducts.filter((product) => {
        const stock = getProductStock(product);
        return stock !== null && stock > 0 && stock <= LOW_STOCK_THRESHOLD;
      }) : null,
      expiring: overview.products ? activeProducts.filter((product) => hasExpiryAlert(product)) : null,
      unassigned: overview.products ? activeProducts.filter((product) => !product.vendorId) : null,
      recentOrders: orders.slice(0, 5),
    };
  }, [overview]);

  const displayMetric = (value) => value === undefined ? '—' : value;

  return (
    <main className="admin-dashboard">
      <header className="admin-dashboard-header">
        <div>
          <p className="admin-dashboard-eyebrow">STORE OPERATIONS</p>
          <h1>Overview</h1>
          <p>Inventory, suppliers, categories, and orders in one place.</p>
        </div>
        <button type="button" onClick={loadOverview} disabled={loading}>
          <FiRefreshCw aria-hidden="true" />
          {loading ? 'Refreshing…' : 'Refresh'}
        </button>
      </header>

      {errors.length > 0 && (
        <div className="admin-dashboard-error" role="alert">
          <strong>Some dashboard data could not be refreshed.</strong>
          <ul>{errors.map((error) => <li key={error}>{error}</li>)}</ul>
        </div>
      )}

      <section className="admin-dashboard-metrics" aria-label="Store totals">
        <Link to="/listproduct" className="admin-dashboard-metric">
          <span><FiBox aria-hidden="true" /> Products</span>
          <strong>{displayMetric(metrics.productCount)}</strong>
          <small>{metrics.activeProductCount} visible in store</small>
        </Link>
        <Link to="/vendors" className="admin-dashboard-metric">
          <span><FiTruck aria-hidden="true" /> Vendors</span>
          <strong>{displayMetric(metrics.vendorCount)}</strong>
          <small>Supplier records</small>
        </Link>
        <Link to="/categories" className="admin-dashboard-metric">
          <span><FiLayers aria-hidden="true" /> Categories</span>
          <strong>{displayMetric(metrics.categoryCount)}</strong>
          <small>Product groups</small>
        </Link>
        <Link to="/adminorder" className="admin-dashboard-metric">
          <span><FiShoppingBag aria-hidden="true" /> Open orders</span>
          <strong>{displayMetric(metrics.openOrderCount)}</strong>
          <small>{displayMetric(metrics.pendingOrderCount)} awaiting confirmation</small>
        </Link>
      </section>

      <section className="admin-dashboard-section">
        <div className="admin-dashboard-section-heading">
          <div>
            <h2>Needs attention</h2>
            <p>Items that may need an inventory or supplier follow-up.</p>
          </div>
          <FiAlertTriangle aria-hidden="true" />
        </div>
        <div className="admin-dashboard-alerts">
          <Link to="/listproduct?inventory=out-of-stock">
            <strong>{displayMetric(metrics.outOfStock?.length)}</strong>
            <span>Active products out of stock</span>
          </Link>
          <Link to="/listproduct?inventory=low-stock">
            <strong>{displayMetric(metrics.lowStock?.length)}</strong>
            <span>Low stock (1–{LOW_STOCK_THRESHOLD})</span>
          </Link>
          <Link to={`/listproduct?inventory=expiring`}>
            <strong>{displayMetric(metrics.expiring?.length)}</strong>
            <span>Expired or expiring in {EXPIRY_ALERT_DAYS} days</span>
          </Link>
          <Link to="/listproduct?vendor=unassigned">
            <strong>{displayMetric(metrics.unassigned?.length)}</strong>
            <span>Products without a vendor</span>
          </Link>
        </div>
      </section>

      <section className="admin-dashboard-section">
        <div className="admin-dashboard-section-heading">
          <div>
            <h2>Quick actions</h2>
            <p>Go directly to common store-management tasks.</p>
          </div>
        </div>
        <div className="admin-dashboard-actions">
          <Link to="/addproduct"><FiPlus aria-hidden="true" /> Add product</Link>
          <Link to="/listproduct"><FiBox aria-hidden="true" /> Manage products</Link>
          <Link to="/vendors"><FiUsers aria-hidden="true" /> Manage vendors</Link>
          <Link to="/categories"><FiLayers aria-hidden="true" /> Manage categories</Link>
          <Link to="/adminorder"><FiShoppingBag aria-hidden="true" /> Manage orders</Link>
          <Link to="/settings"><FiSettings aria-hidden="true" /> Shipping &amp; discounts</Link>
        </div>
      </section>

      <section className="admin-dashboard-section">
        <div className="admin-dashboard-section-heading">
          <div>
            <h2>Recent orders</h2>
            <p>Latest customer orders and their current status.</p>
          </div>
          <Link to="/adminorder">View all orders</Link>
        </div>
        {metrics.recentOrders.length ? (
          <div className="admin-dashboard-orders">
            {metrics.recentOrders.map((order) => (
              <article key={order._id}>
                <div>
                  <strong>{order.name || 'Customer'}</strong>
                  <span>#{String(order._id).slice(-8).toUpperCase()} · {formatDate(order.date)}</span>
                </div>
                <span className={`admin-dashboard-order-status ${String(order.status || '').toLowerCase()}`}>
                  {order.status || 'Unknown'}
                </span>
                <strong>PKR {Number(order.totalPrice || 0).toLocaleString()}</strong>
              </article>
            ))}
          </div>
        ) : (
          <p className="admin-dashboard-empty">
            {overview.orders ? 'No orders have been placed yet.' : 'Order data is not available.'}
          </p>
        )}
      </section>

      {loading && !overview.products && (
        <p className="admin-dashboard-loading" role="status">Loading store overview…</p>
      )}
    </main>
  );
};

export default AdminDashboard;
