import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { FiChevronDown } from "react-icons/fi";
import "./Css/MyOrdersPage.css";
import { apiUrl } from '../api';

const MyOrdersPage = () => {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(Boolean(localStorage.getItem("auth-token")));
  const [authRequired, setAuthRequired] = useState(!localStorage.getItem("auth-token"));
  const [expandedOrders, setExpandedOrders] = useState({});
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [cancelling, setCancelling] = useState(false);
  const [alert, setAlert] = useState({ show: false, message: "", type: "" });

  // Fetch orders inside useEffect
  useEffect(() => {
    const fetchOrders = async () => {
      const token = localStorage.getItem("auth-token");
      if (!token) {
        setAuthRequired(true);
        setLoading(false);
        return;
      }

      try {
        const response = await fetch(apiUrl('/myorders'), {
          method: "GET",
          headers: {
            "auth-token": token,
          },
        });

        if (response.status === 401) {
          localStorage.removeItem("auth-token");
          setAuthRequired(true);
          setLoading(false);
          return;
        }

        if (!response.ok) {
          const text = await response.text();
          console.error("Failed to load orders:", text);
          showAlert("Failed to load orders", "error");
          setLoading(false);
          return;
        }

        const data = await response.json();
        console.log(" My Orders:", data);
        
        // Handle both array and object response formats
        const ordersArray = Array.isArray(data) ? data : data.orders || [];
        setOrders(ordersArray);
        setLoading(false);
      } catch (error) {
        console.error("⚠️ Error fetching orders:", error);
        showAlert("Network error while loading orders", "error");
        setLoading(false);
      }
    };

    fetchOrders();
  }, []);

  // Alert system
  const showAlert = (message, type = "info") => {
    setAlert({ show: true, message, type });
    setTimeout(() => {
      setAlert({ show: false, message: "", type: "" });
    }, 4000);
  };

  //  When user clicks cancel
  const handleCancelClick = (order) => {
    setSelectedOrder(order);
    setShowCancelModal(true);
  };

  // Confirm cancellation
  const handleConfirmCancel = async () => {
    if (!selectedOrder) return;
    setCancelling(true);

    try {
      const response = await fetch(
        apiUrl(`/cancelorder/${selectedOrder._id}`),
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            "auth-token": localStorage.getItem("auth-token"),
          },
        }
      );

      const responseText = await response.text();
      let result = {};
      try {
        result = responseText ? JSON.parse(responseText) : {};
      } catch {
        result = {};
      }
      if (!response.ok || result.success !== true) {
        throw new Error(
          result.message || result.error || `Failed to cancel order (${response.status})`
        );
      }

      console.log(" Order cancelled:", result);

      setOrders((prevOrders) =>
        prevOrders.map((order) => order._id === selectedOrder._id
          ? { ...order, status: result.order?.status || "Cancelled" }
          : order)
      );

      setShowCancelModal(false);
      setSelectedOrder(null);
      showAlert("Order cancelled successfully!", "success");
    } catch (error) {
      console.error(" Error cancelling order:", error);
      showAlert(error.message || "Failed to cancel order.", "error");
    } finally {
      setCancelling(false);
    }
  };

  const handleCloseModal = () => {
    setShowCancelModal(false);
    setSelectedOrder(null);
  };

  const canCancelOrder = (order) =>
    order.status === "Pending" || order.status === "Confirmed";

  //  Format date
  const formatDate = (dateString) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  return (
    <div className="orders-container">
      <h2>My Orders</h2>

      {/* Alert */}
      {alert.show && (
        <div className={`alert alert-${alert.type}`}>
          <span className="alert-message">{alert.message}</span>
          <button
            className="alert-close"
            onClick={() => setAlert({ show: false, message: "", type: "" })}
          >
            ×
          </button>
        </div>
      )}

      {authRequired ? (
        <div className="empty-state">
          <p>Sign in to view and manage your orders.</p>
          <Link className="btn-primary orders-login-link" to="/login">Sign in</Link>
        </div>
      ) : null}

      {/*  Cancel Confirmation Modal */}
      {!authRequired && showCancelModal && (
        <div className="modal-overlay">
          <div className="modal-content">
            <h3>Cancel Order</h3>
            <p>
              Are you sure you want to cancel order{" "}
              <strong>#{selectedOrder?._id.slice(-8)}</strong>?
            </p>
            <p>This action cannot be undone.</p>

            <div className="modal-actions">
              <button
                className="btn-secondary"
                onClick={handleCloseModal}
                disabled={cancelling}
              >
                No, Keep Order
              </button>
              <button
                className="btn-danger"
                onClick={handleConfirmCancel}
                disabled={cancelling}
              >
                {cancelling ? "Cancelling..." : "Yes, Cancel Order"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Orders list */}
      {authRequired ? null : loading ? (
        <div className="loading-state">
          <div className="loading-spinner"></div>
          <p>Loading your orders...</p>
        </div>
      ) : orders.length === 0 ? (
        <div className="empty-state">
          <div className="empty-icon">📦</div>
          <p>No orders yet.</p>
          <p className="empty-subtext">Start shopping to see your orders here!</p>
          <button 
            className="btn-primary" 
            onClick={() => window.location.href = '/shop'}
          >
            Start Shopping
          </button>
        </div>
      ) : (
        <div className="orders-list">
          {orders.map((order) => {
            const detailsExpanded = Boolean(expandedOrders[order._id]);
            return (
            <div key={order._id} className="order-card">
              <div className="order-header">
                <div className="order-info">
                  <span className="order-id">Order # {order._id.slice(-8).toUpperCase()}</span>
                  <span className="order-date">{formatDate(order.date)}</span>
                </div>
                <span className={`status ${order.status.toLowerCase()}`}>
                  {order.status}
                </span>
              </div>

              <div className="order-overview">
                <div className="order-overview-total">
                  <span>Order total</span>
                  <strong>Rs. {order.totalPrice}</strong>
                </div>
                <span className="order-overview-items">
                  {order.products?.length || 0} {order.products?.length === 1 ? 'item' : 'items'}
                </span>
                <button
                  type="button"
                  className="order-details-toggle"
                  aria-expanded={detailsExpanded}
                  aria-controls={`order-details-${order._id}`}
                  onClick={() => setExpandedOrders((current) => ({
                    ...current,
                    [order._id]: !current[order._id],
                  }))}
                >
                  {detailsExpanded ? 'Hide details' : 'Show details'}
                  <FiChevronDown aria-hidden="true" />
                </button>
              </div>

              <div
                className="order-expanded-details"
                id={`order-details-${order._id}`}
                hidden={!detailsExpanded}
              >
                <div className="order-details">
                  <div className="shipping-info">
                    <p><strong>Delivery Address:</strong></p>
                    <p>{order.name}, {order.phone}</p>
                    <p>{order.address}, {order.city}</p>
                    <p><strong>Payment Method:</strong> {order.paymentMethod}</p>
                  </div>

                  <div className="order-total">
                    {Number.isFinite(Number(order.subtotal)) && (
                      <p><strong>Subtotal:</strong> Rs. {order.subtotal}</p>
                    )}
                    {Number(order.productDiscount) > 0 && (
                      <p><strong>Product savings:</strong> − Rs. {order.productDiscount}</p>
                    )}
                    {Number(order.orderDiscountAmount) > 0 && (
                      <p>
                        <strong>Order discount ({order.orderDiscountPercent}%):</strong>
                        {' '}− Rs. {order.orderDiscountAmount}
                      </p>
                    )}
                    {Number.isFinite(Number(order.shippingFee)) && (
                      <p><strong>Shipping:</strong> {Number(order.shippingFee) ? `Rs. ${order.shippingFee}` : 'Free'}</p>
                    )}
                    <p><strong>Total Amount:</strong> Rs. {order.totalPrice}</p>
                  </div>
                </div>

                <div className="order-products">
                  <h4>Ordered Items ({order.products?.length || 0})</h4>
                  <div className="products-grid">
                    {order.products && order.products.length > 0 ? (
                      order.products.map((product, index) => (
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
                          <div className="product-details">
                            <h5 className="product-name">{product.name}</h5>
                            {(product.variant || product.size) && (
                              <p className="product-size">Option: {product.variant || product.size}</p>
                            )}
                            <p className="product-quantity">Qty: {product.quantity}</p>
                            <p className="product-price">Rs. {product.price} each</p>
                            <p className="product-total">
                              Total: Rs. {product.price * product.quantity}
                            </p>
                          </div>
                        </div>
                      ))
                    ) : (
                      <p className="no-products">No products found in this order</p>
                    )}
                  </div>
                </div>
              </div>

              {canCancelOrder(order) && (
                <div className="order-actions">
                  <button
                    className="btn-cancel"
                    onClick={() => handleCancelClick(order)}
                    disabled={cancelling}
                  >
                    Cancel Order
                  </button>
                </div>
              )}
            </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default MyOrdersPage;