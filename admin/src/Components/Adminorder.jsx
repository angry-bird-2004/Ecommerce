import React, { useEffect, useState } from "react";
import "./Adminorder.css";
import { CiSearch } from "react-icons/ci";
import { adminFetch } from "../api";

const Adminorder = () => {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState('');
  const [pageSuccess, setPageSuccess] = useState('');
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [showOrderModal, setShowOrderModal] = useState(false);
  const [statusUpdating, setStatusUpdating] = useState({});
  const [pricingDraft, setPricingDraft] = useState({
    shippingFee: '0',
    orderDiscountPercent: '0',
    products: [],
  });
  const [pricingSaving, setPricingSaving] = useState(false);
  const [pricingError, setPricingError] = useState('');
  const [pricingSuccess, setPricingSuccess] = useState('');
  const [filterStatus, setFilterStatus] = useState("all");
  const [searchTerm, setSearchTerm] = useState("");

  // Fetch all orders
  const fetchOrders = async () => {
    try {
      setLoading(true);
      setPageError('');
      const response = await adminFetch("/allorders");
      const data = await response.json();
      const fetchedOrders = Array.isArray(data) ? data : data.orders;
      if (!response.ok || data.success === false || !Array.isArray(fetchedOrders)) {
        throw new Error(data.message || `Request failed (${response.status})`);
      }
      setOrders(fetchedOrders);
    } catch (err) {
      console.error("Error fetching orders:", err);
      setPageError(`Failed to load orders: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOrders();
  }, []);

  // Update order status
  const updateStatus = async (orderId, newStatus) => {
    try {
      setPageError('');
      setPageSuccess('');
      setStatusUpdating(prev => ({ ...prev, [orderId]: true }));

      const response = await adminFetch(`/admin/update-order-status/${orderId}`, {
        method: "PUT",
        headers: { Accept: "application/json", "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus }),
      });
      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.message || `Request failed (${response.status})`);
      }

      const updatedStatus = data.order?.status || newStatus;
      setOrders(prevOrders =>
        prevOrders.map(order => order._id === orderId
          ? { ...order, status: updatedStatus }
          : order)
      );

      if (selectedOrder?._id === orderId) {
        setSelectedOrder(prev => ({ ...prev, status: updatedStatus }));
      }
      setPageSuccess(`Order status changed to ${updatedStatus}.`);
    } catch (err) {
      console.error("Error updating order status:", err);
      setPageError(`Could not update order status: ${err.message}`);
    } finally {
      setStatusUpdating(prev => ({ ...prev, [orderId]: false }));
    }
  };

  // View order details
  const viewOrderDetails = async (orderId) => {
    try {
      const response = await adminFetch(`/admin/order/${orderId}`);
      const data = await response.json();
      if (!response.ok || !data.success || !data.order) {
        throw new Error(data.message || `Request failed (${response.status})`);
      }
      setPricingDraft({
        shippingFee: String(data.order.shippingFee ?? 0),
        orderDiscountPercent: String(data.order.orderDiscountPercent ?? 0),
        products: (data.order.products || []).map((product, index) => ({
          index,
          name: product.name,
          option: product.variant || product.size || '',
          quantity: product.quantity,
          price: String(product.price),
        })),
      });
      setPricingError('');
      setPricingSuccess('');
      setSelectedOrder(data.order);
      setShowOrderModal(true);
    } catch (err) {
      console.error("Error fetching order details:", err);
      setPageError(`Could not load order details: ${err.message}`);
    }
  };

  const updateConfirmedOrderPricing = async (event) => {
    event.preventDefault();
    if (!selectedOrder) return;

    setPricingSaving(true);
    setPricingError('');
    setPricingSuccess('');
    try {
      const response = await adminFetch(`/admin/order/${selectedOrder._id}/pricing`, {
        method: 'PUT',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({
          shippingFee: Number(pricingDraft.shippingFee),
          orderDiscountPercent: Number(pricingDraft.orderDiscountPercent),
          products: pricingDraft.products.map(({ index, price }) => ({
            index,
            price: Number(price),
          })),
        }),
      });
      const data = await response.json();
      if (!response.ok || !data.success || !data.order) {
        throw new Error(data.message || `Request failed (${response.status})`);
      }

      setSelectedOrder(data.order);
      setOrders((current) => current.map((order) =>
        order._id === data.order._id ? data.order : order
      ));
      setPricingDraft({
        shippingFee: String(data.order.shippingFee),
        orderDiscountPercent: String(data.order.orderDiscountPercent),
        products: (data.order.products || []).map((product, index) => ({
          index,
          name: product.name,
          option: product.variant || product.size || '',
          quantity: product.quantity,
          price: String(product.price),
        })),
      });
      setPricingSuccess('Confirmed COD bill updated.');
    } catch (requestError) {
      console.error('Error adjusting confirmed order bill:', requestError);
      setPricingError(requestError.message || 'Could not adjust this order bill');
    } finally {
      setPricingSaving(false);
    }
  };

  // Close order modal
  const closeOrderModal = () => {
    setShowOrderModal(false);
    setSelectedOrder(null);
  };

  // Filter orders by status
  const filteredOrders = orders.filter(order => {
    const matchesStatus = filterStatus === "all" || order.status === filterStatus;
    const matchesSearch = order.name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         order._id?.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         order.phone?.includes(searchTerm);
    return matchesStatus && matchesSearch;
  });

  // Get status badge class
  const getStatusClass = (status) => {
    switch (status) {
      case 'Pending': return 'status-pending';
      case 'Confirmed': return 'status-confirmed';
      case 'Processing': return 'status-processing';
      case 'Shipped': return 'status-shipped';
      case 'Delivered': return 'status-delivered';
      case 'Cancelled': return 'status-cancelled';
      default: return 'status-pending';
    }
  };

  // Get next available statuses
  const getNextStatusOptions = (currentStatus) => {
    const statusFlow = {
      'Pending': ['Confirmed', 'Processing', 'Cancelled'],
      'Confirmed': ['Processing', 'Shipped', 'Cancelled'],
      'Processing': ['Shipped', 'Delivered'],
      'Shipped': ['Delivered'],
      'Delivered': [], // Final status
      'Cancelled': [] // Final status
    };
    return statusFlow[currentStatus] || [];
  };

  // Format date
  const formatDate = (dateString) => {
    const date = new Date(dateString);
    if (Number.isNaN(date.getTime())) return 'Date unavailable';
    return date.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  // Count orders by status
  const orderCounts = {
    all: orders.length,
    Pending: orders.filter(o => o.status === 'Pending').length,
    Confirmed: orders.filter(o => o.status === 'Confirmed').length,
    Processing: orders.filter(o => o.status === 'Processing').length,
    Shipped: orders.filter(o => o.status === 'Shipped').length,
    Delivered: orders.filter(o => o.status === 'Delivered').length,
    Cancelled: orders.filter(o => o.status === 'Cancelled').length,
  };

  return (
    <div className="admin-page">
      <div className="admin-header">
        <div className="header-left">
          <h2>Order Management</h2>
          <p className="subtitle">Manage and track customer orders</p>
        </div>
        <button onClick={fetchOrders} className="btn-refresh" disabled={loading}>
           {loading ? 'Loading…' : 'Refresh Orders'}
        </button>
      </div>
      {pageError && <p className="admin-page-message error" role="alert">{pageError}</p>}
      {pageSuccess && <p className="admin-page-message success" role="status">{pageSuccess}</p>}

      {/* Stats Cards */}
      <div className="stats-cards">
        <div className="stat-card total">
          <h3>{orderCounts.all}</h3>
          <p>Total Orders</p>
        </div>
        <div className="stat-card pending">
          <h3>{orderCounts.Pending}</h3>
          <p>Pending</p>
        </div>
        <div className="stat-card confirmed">
          <h3>{orderCounts.Confirmed}</h3>
          <p>Confirmed</p>
        </div>
        <div className="stat-card processing">
          <h3>{orderCounts.Processing}</h3>
          <p>Processing</p>
        </div>
        <div className="stat-card shipped">
          <h3>{orderCounts.Shipped}</h3>
          <p>Shipped</p>
        </div>
        <div className="stat-card delivered">
          <h3>{orderCounts.Delivered}</h3>
          <p>Delivered</p>
        </div>
      </div>

      {/* Filters */}
      <div className="filters-section">
        <div className="search-box">
          <input
            type="text"
            placeholder="Search by name, order ID, or phone... "
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="search-input"  
          />
        </div>
        <div className="status-filters">
          <button 
            className={`filter-btn ${filterStatus === 'all' ? 'active' : ''}`}
            onClick={() => setFilterStatus('all')}
          >
            All ({orderCounts.all})
          </button>
          {['Pending', 'Confirmed', 'Processing', 'Shipped', 'Delivered', 'Cancelled'].map(status => (
            <button
              key={status}
              className={`filter-btn ${filterStatus === status ? 'active' : ''}`}
              onClick={() => setFilterStatus(status)}
            >
              {status} ({orderCounts[status]})
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="loading">
          <div className="spinner"></div>
          <p>Loading orders...</p>
        </div>
      ) : filteredOrders.length === 0 ? (
        <div className="no-orders">
          <p>No orders found</p>
          <button onClick={() => { setFilterStatus('all'); setSearchTerm(''); }} className="btn-primary">
            Show All Orders
          </button>
        </div>
      ) : (
        <div className="orders-container">
          <table className="orders-table">
            <thead>
              <tr>
                <th>Order ID</th>
                <th>Customer</th>
                <th>Date</th>
                <th>Items</th>
                <th>Total</th>
                <th>Payment</th>
                <th>Status</th>
                <th>Update Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredOrders.map((order) => {
                const nextStatusOptions = getNextStatusOptions(order.status);
                const canUpdate = nextStatusOptions.length > 0;
                
                return (
                  <tr key={order._id} className="order-row">
                    <td className="order-id" data-label="Order ID">
                      #{order._id.slice(-8).toUpperCase()}
                    </td>
                    <td className="customer-info" data-label="Customer">
                      <div className="customer-name">{order.name}</div>
                      <div className="customer-phone">{order.phone}</div>
                      <div className="customer-address">{order.city}</div>
                    </td>
                    <td className="order-date" data-label="Date">
                      {formatDate(order.date)}
                    </td>
                    <td className="order-items" data-label="Items">
                      {order.products ? order.products.length : 0} items
                    </td>
                    <td className="order-total" data-label="Total">
                      Rs {order.totalPrice}
                    </td>
                    <td className="payment-method" data-label="Payment">
                      <span className={`payment-badge ${order.paymentMethod}`}>
                        {order.paymentMethod}
                      </span>
                    </td>
                    <td className="order-status" data-label="Status">
                      <span className={`status-badge ${getStatusClass(order.status)}`}>
                        {order.status}
                      </span>
                    </td>
                    <td className="status-update" data-label="Update status">
                      {canUpdate ? (
                        <select
                          value=""
                          onChange={(e) => updateStatus(order._id, e.target.value)}
                          disabled={statusUpdating[order._id]}
                          className="status-select"
                        >
                          <option value="">Update to...</option>
                          {nextStatusOptions.map(status => (
                            <option key={status} value={status}>
                              {status}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className="final-status">Final Status</span>
                      )}
                      {statusUpdating[order._id] && (
                        <div className="updating-spinner"></div>
                      )}
                    </td>
                    <td className="order-actions" data-label="Details">
                      <button 
                        onClick={() => viewOrderDetails(order._id)}
                        className="btn-view"
                        title="View order details"
                      >
                        👁️ Details
                      </button>
                      <button
                        type="button"
                        className="btn-edit-bill"
                        onClick={() => viewOrderDetails(order._id)}
                        disabled={order.paymentMethod !== 'cod' || order.status !== 'Confirmed'}
                        title={order.paymentMethod === 'cod' && order.status === 'Confirmed'
                          ? 'Edit product prices, discount, and shipping'
                          : 'Only confirmed cash-on-delivery orders can be edited'}
                      >
                        Edit bill
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Order Details Modal */}
      {showOrderModal && selectedOrder && (
        <div className="modal-overlay">
          <div className="modal-content large-modal">
            <div className="modal-header">
              <h3>Order Details - #{selectedOrder._id.slice(-8).toUpperCase()}</h3>
              <button onClick={closeOrderModal} className="btn-close">×</button>
            </div>
            
            <div className="order-details">
              <div className="details-grid">
                <div className="detail-section">
                  <h4> Customer Information</h4>
                  <div className="detail-item">
                    <label>Name:</label>
                    <span>{selectedOrder.name}</span>
                  </div>
                  <div className="detail-item">
                    <label>Phone:</label>
                    <span>{selectedOrder.phone}</span>
                  </div>
                  <div className="detail-item">
                    <label>Address:</label>
                    <span>{selectedOrder.address}, {selectedOrder.city}</span>
                  </div>
                </div>

                <div className="detail-section">
                  <h4> Order Information</h4>
                  <div className="detail-item">
                    <label>Order Date:</label>
                    <span>{formatDate(selectedOrder.date)}</span>
                  </div>
                  <div className="detail-item">
                    <label>Payment Method:</label>
                    <span className={`payment-badge ${selectedOrder.paymentMethod}`}>
                      {selectedOrder.paymentMethod}
                    </span>
                  </div>
                  <div className="detail-item">
                    <label>Current Status:</label>
                    <span className={`status-badge ${getStatusClass(selectedOrder.status)}`}>
                      {selectedOrder.status}
                    </span>
                  </div>
                  {Number.isFinite(Number(selectedOrder.subtotal)) && (
                    <div className="detail-item">
                      <label>Subtotal:</label>
                      <span>Rs {selectedOrder.subtotal}</span>
                    </div>
                  )}
                  {Number(selectedOrder.productDiscount) > 0 && (
                    <div className="detail-item">
                      <label>Product savings:</label>
                      <span>− Rs {selectedOrder.productDiscount}</span>
                    </div>
                  )}
                  {Number(selectedOrder.orderDiscountAmount) > 0 && (
                    <div className="detail-item">
                      <label>Order discount ({selectedOrder.orderDiscountPercent}%):</label>
                      <span>− Rs {selectedOrder.orderDiscountAmount}</span>
                    </div>
                  )}
                  {Number.isFinite(Number(selectedOrder.shippingFee)) && (
                    <div className="detail-item">
                      <label>Shipping:</label>
                      <span>{Number(selectedOrder.shippingFee) ? `Rs ${selectedOrder.shippingFee}` : 'Free'}</span>
                    </div>
                  )}
                  <div className="detail-item">
                    <label>Total Amount:</label>
                    <span className="total-amount">Rs {selectedOrder.totalPrice}</span>
                  </div>
                </div>
              </div>

              {selectedOrder.paymentMethod === 'cod' && selectedOrder.status === 'Confirmed' ? (
                <form className="order-pricing-editor" onSubmit={updateConfirmedOrderPricing}>
                  <div>
                    <h4>Adjust confirmed COD bill</h4>
                    <p>Changes apply to this order only. Set either value to 0 to remove that fee or discount.</p>
                  </div>
                  {pricingError && <p className="order-pricing-message error" role="alert">{pricingError}</p>}
                  {pricingSuccess && <p className="order-pricing-message success" role="status">{pricingSuccess}</p>}
                  <div className="order-pricing-fields">
                    <label>
                      Shipping fee (PKR)
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={pricingDraft.shippingFee}
                        onChange={(event) => setPricingDraft((current) => ({
                          ...current,
                          shippingFee: event.target.value,
                        }))}
                        required
                      />
                    </label>
                    <label>
                      Order discount (%)
                      <input
                        type="number"
                        min="0"
                        max="100"
                        step="0.01"
                        value={pricingDraft.orderDiscountPercent}
                        onChange={(event) => setPricingDraft((current) => ({
                          ...current,
                          orderDiscountPercent: event.target.value,
                        }))}
                        required
                      />
                    </label>
                  </div>
                  <div className="order-pricing-products">
                    <h5>Product prices</h5>
                    {pricingDraft.products.map((product) => (
                      <label key={product.index}>
                        <span>
                          {product.name}
                          {product.option && ` (${product.option})`}
                          {' · '}Qty {product.quantity}
                        </span>
                        <span className="order-pricing-unit-input">
                          <span>PKR</span>
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={product.price}
                            onChange={(event) => setPricingDraft((current) => ({
                              ...current,
                              products: current.products.map((entry) =>
                                entry.index === product.index
                                  ? { ...entry, price: event.target.value }
                                  : entry
                              ),
                            }))}
                            required
                          />
                          <span>each</span>
                        </span>
                      </label>
                    ))}
                  </div>
                  <button type="submit" className="order-pricing-save" disabled={pricingSaving}>
                    {pricingSaving ? 'Saving changes…' : 'Save bill changes'}
                  </button>
                </form>
              ) : (
                <p className="order-pricing-locked" role="status">
                  Bill adjustments are available only for confirmed cash-on-delivery orders. Card-paid orders are locked.
                </p>
              )}

              {selectedOrder.pricingAdjustments?.length > 0 && (
                <section className="order-pricing-history" aria-label="Previous bill totals">
                  <h4>Previous bill totals</h4>
                  {selectedOrder.pricingAdjustments.map((adjustment, index) => (
                    <div key={`${adjustment.updatedAt}-${index}`}>
                      <span>{formatDate(adjustment.updatedAt)}</span>
                      <span>Rs {adjustment.totalPrice}</span>
                    </div>
                  ))}
                </section>
              )}

              <div className="detail-section">
                <h4> Ordered Products ({selectedOrder.products?.length || 0})</h4>
                <div className="products-list">
                  {selectedOrder.products && selectedOrder.products.map((product, index) => (
                    <div key={index} className="product-item">
                      <div className="product-image">
                        <img 
                          src={product.image} 
                          alt={product.name}
                          onError={(e) => {
                            e.target.src = '/assets/placeholder-image.jpg';
                          }}
                        />
                      </div>
                      <div className="product-info">
                        <h5>{product.name}</h5>
                        <div className="product-meta">
                          {(product.variant || product.size) && (
                            <span>Option: {product.variant || product.size}</span>
                          )}
                          <span>Qty: {product.quantity}</span>
                          <span>Price: Rs {product.price}</span>
                        </div>
                        <p className="product-total">
                          Item Total: Rs {product.price * product.quantity}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="modal-actions">
                <div className="status-update-section">
                  <label>Update Order Status:</label>
                  <select
                    value=""
                    onChange={(e) => updateStatus(selectedOrder._id, e.target.value)}
                    disabled={statusUpdating[selectedOrder._id] || getNextStatusOptions(selectedOrder.status).length === 0}
                    className="status-select large"
                  >
                    <option value="">Select new status...</option>
                    {getNextStatusOptions(selectedOrder.status).map(status => (
                      <option key={status} value={status}>
                        {status}
                      </option>
                    ))}
                  </select>
                  {statusUpdating[selectedOrder._id] && (
                    <span className="updating-text">Updating...</span>
                  )}
                </div>
                <button onClick={closeOrderModal} className="btn-secondary">
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Adminorder;