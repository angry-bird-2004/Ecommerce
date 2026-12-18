import React, { useEffect, useState, useContext } from "react";
import { useLocation, useNavigate } from 'react-router-dom';
import { ShopContext } from '../../src/context/ShopContext';
import "./Css/CheckoutPage.css";
import {loadStripe} from '@stripe/stripe-js';
import {
  Elements,
  useStripe,
  useElements,
  CardNumberElement,
  CardExpiryElement,
  CardCvcElement
} from '@stripe/react-stripe-js';
import { apiUrl } from '../api';
import { parseCartKey } from '../utils/cart';

// Initialize Stripe
const stripeConfigured = Boolean(process.env.REACT_APP_STRIPE_PUBLIC_KEY);
const stripePromise = stripeConfigured
  ? loadStripe(process.env.REACT_APP_STRIPE_PUBLIC_KEY)
  : Promise.resolve(null);

// Stripe Elements component
const StripeCardForm = ({ checkoutData, totalAmount, onPaymentSuccess, onPaymentError, disabled }) => {
  const stripe = useStripe();
  const elements = useElements();
  const [isProcessing, setIsProcessing] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    e.stopPropagation(); //  ADD THIS to prevent event bubbling
    
    if (!stripe || !elements || disabled) {
      return;
    }

    setIsProcessing(true);

    try {
      const cardNumber = elements.getElement(CardNumberElement);
      
      // Create payment method using Stripe Elements
      const { error: pmError, paymentMethod } = await stripe.createPaymentMethod({
        type: 'card',
        card: cardNumber,
        billing_details: {
          name: checkoutData.cardHolder,
          email: JSON.parse(localStorage.getItem('user'))?.email || '',
          phone: checkoutData.phone,
          address: {
            line1: checkoutData.address,
            city: checkoutData.city,
          }
        }
      });

      if (pmError) {
        throw new Error(pmError.message);
      }

      // Create payment intent
      const token = localStorage.getItem('auth-token');
      const response = await fetch(apiUrl('/create-payment-intent'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'auth-token': token
        },
        body: JSON.stringify({
          amount: totalAmount * 100,
          currency: 'pkr',
          orderData: {
            name: checkoutData.name,
            phone: checkoutData.phone,
            address: checkoutData.address,
            city: checkoutData.city
          }
        })
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || 'Failed to create payment intent');
      }

      // Confirm payment with the client secret
      const { error: confirmError, paymentIntent } = await stripe.confirmCardPayment(
        result.clientSecret,
        {
          payment_method: paymentMethod.id,
        }
      );

      if (confirmError) {
        throw new Error(confirmError.message);
      }

      if (paymentIntent.status === 'succeeded') {
        onPaymentSuccess(paymentIntent.id);
      }

    } catch (error) {
      onPaymentError(error);
    } finally {
      setIsProcessing(false);
    }
  };

  const cardElementOptions = {
    style: {
      base: {
        fontSize: '16px',
        color: '#424770',
        '::placeholder': {
          color: '#aab7c4',
        },
        padding: '10px 12px',
      },
      invalid: {
        color: '#9e2146',
      },
    },
  };

  return (
    <div className="stripe-elements-container">
      <form onSubmit={handleSubmit} className="stripe-form">
        <div className="stripe-element-group">
          <label>Card Number</label>
          <div className="stripe-element-wrapper">
            <CardNumberElement options={cardElementOptions} />
          </div>
        </div>

        <div className="card-row">
          <div className="stripe-element-group">
            <label>Expiry Date</label>
            <div className="stripe-element-wrapper">
              <CardExpiryElement options={cardElementOptions} />
            </div>
          </div>

          <div className="stripe-element-group">
            <label>CVC</label>
            <div className="stripe-element-wrapper">
              <CardCvcElement options={cardElementOptions} />
            </div>
          </div>
        </div>

        <button 
          type="submit" 
          disabled={!stripe || isProcessing || disabled}
          className={`stripe-pay-btn ${isProcessing ? 'processing' : ''}`}
        >
          {isProcessing ? 'Processing...' : `Pay PKR ${totalAmount}`}
        </button>
      </form>
    </div>
  );
};

// Main Checkout Component
const CheckoutPage = () => {
  const {
    cartItems,
    all_products,
    clearCart,
    getCartPricing,
    loadStoreSettings,
    storeSettingsLoading,
    storeSettingsError,
  } = useContext(ShopContext);
  const pricing = getCartPricing();
  const navigate = useNavigate();
  const location = useLocation();
  const isAuthenticated = Boolean(localStorage.getItem('auth-token'));

  const [checkoutData, setCheckoutData] = useState({
    name: "",
    phone: "",
    address: "",
    city: "",
    paymentMethod: "cod",
    cardHolder: "",
  });

  const [showAlert, setShowAlert] = useState(false);
  const [alertType, setAlertType] = useState("success");
  const [alertMessage, setAlertMessage] = useState("");
  const [isProcessing, setIsProcessing] = useState(false);
  const [cardErrors, setCardErrors] = useState({});

  useEffect(() => {
    const paymentMessage = location.state?.paymentError ||
      (new URLSearchParams(location.search).get('payment') === 'cancelled'
        ? 'Payment was cancelled. You were not charged.'
        : '');
    if (!paymentMessage) return;

    setAlertType('error');
    setAlertMessage(paymentMessage);
    setShowAlert(true);
    const timeoutId = setTimeout(() => setShowAlert(false), 5000);
    return () => clearTimeout(timeoutId);
  }, [location.search, location.state]);

  useEffect(() => {
    if (!isAuthenticated) {
      navigate('/login', { replace: true, state: { from: '/checkout' } });
    }
  }, [isAuthenticated, navigate]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setCheckoutData({ ...checkoutData, [name]: value });
    
    if (name.startsWith('card') && cardErrors[name]) {
      setCardErrors(prev => ({ ...prev, [name]: '' }));
    }
  };

  const showNotification = (type, message) => {
    setAlertType(type);
    setAlertMessage(message);
    setShowAlert(true);
    setTimeout(() => {
      setShowAlert(false);
    }, 5000);
  };

  const closeAlert = () => {
    setShowAlert(false);
  };

  // Handle successful Stripe payment
  const handleStripePaymentSuccess = async (paymentIntentId) => {
    try {
      const token = localStorage.getItem('auth-token');
      const confirmResponse = await fetch(apiUrl('/confirm-payment'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'auth-token': token
        },
        body: JSON.stringify({ paymentIntentId })
      });

      const result = await confirmResponse.json();

      if (!confirmResponse.ok) {
        throw new Error(result.message || 'Failed to create order');
      }

      showNotification("success", "Payment successful! Order placed.");
      
      // Reset form
      setCheckoutData({
        name: "",
        phone: "",
        address: "",
        city: "",
        paymentMethod: "cod",
        cardHolder: "",
      });

      // Clear cart
      if (clearCart) {
        clearCart();
      }

      // Redirect
      setTimeout(() => {
        window.location.href = '/myorders';
      }, 2000);

    } catch (error) {
      showNotification("error", error.message);
    }
  };

  // Handle Stripe payment error
  const handleStripePaymentError = (error) => {
    showNotification("error", error.message);
  };

  // Process COD Order
  const processCODOrder = async (orderData) => {
    try {
      const token = localStorage.getItem('auth-token');
      const response = await fetch(apiUrl('/placeorder'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'auth-token': token
        },
        body: JSON.stringify(orderData)
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || 'Failed to place order');
      }

      return result;
    } catch (error) {
      throw error;
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (storeSettingsLoading || storeSettingsError) {
      showNotification('error', storeSettingsError || 'Loading current shipping and discount settings');
      return;
    }
    
    if (checkoutData.paymentMethod === "cod") {
      setIsProcessing(true);
      try {
        // Validate required fields for COD
        if (!checkoutData.name || !checkoutData.phone || !checkoutData.address || !checkoutData.city) {
          throw new Error('Please fill all required fields');
        }

        const orderData = {
          name: checkoutData.name,
          phone: checkoutData.phone,
          address: checkoutData.address,
          city: checkoutData.city,
          paymentMethod: "cod"
        };

        const result = await processCODOrder(orderData);
        showNotification("success", result.message || "Order placed successfully!");

        // Reset form
        setCheckoutData({
          name: "",
          phone: "",
          address: "",
          city: "",
          paymentMethod: "cod",
          cardHolder: "",
        });

        // Clear cart
        if (clearCart) {
          clearCart();
        }

        // Redirect
        setTimeout(() => {
          window.location.href = '/myorders';
        }, 2000);

      } catch (error) {
        showNotification("error", error.message);
      } finally {
        setIsProcessing(false);
      }
    }
    // For card payments, do nothing - let Stripe form handle it
  };

  // Display cart summary
  const renderCartSummary = () => {
    const cartDetails = [];
    for (const [cartKey, quantity] of Object.entries(cartItems)) {
      if (quantity > 0) {
        const parsedKey = parseCartKey(cartKey);
        const product = parsedKey && all_products.find((entry) => entry.id === parsedKey.productId);
        if (product) {
          cartDetails.push({
            product,
            option: parsedKey.option === 'default' ? 'Standard' : parsedKey.option,
            quantity,
            total: product.new_price * quantity
          });
        }
      }
    }

    return (
      <div className="cart-summary">
        <h3>Order Summary</h3>
        {storeSettingsError && (
          <div className="checkout-pricing-error" role="alert">
            <span>{storeSettingsError}</span>
            <button type="button" onClick={loadStoreSettings} disabled={storeSettingsLoading}>
              {storeSettingsLoading ? 'Retrying…' : 'Retry'}
            </button>
          </div>
        )}
        {cartDetails.map((item, index) => (
          <div key={index} className="summary-item">
            <img src={item.product.image} alt={item.product.name} width="40" />
            <div className="summary-details">
              <p className="product-name">{item.product.name}</p>
              <p className="product-size">Option: {item.option} | Qty: {item.quantity}</p>
            </div>
            <p className="product-price">
              PKR {item.total}
              {Number(item.product.old_price) > Number(item.product.new_price) && (
                <span className="checkout-old-price">
                  PKR {Number(item.product.old_price) * item.quantity}
                </span>
              )}
            </p>
          </div>
        ))}
        <div className="checkout-pricing-breakdown">
          <div><span>Subtotal</span><strong>PKR {pricing.subtotal}</strong></div>
          {pricing.productDiscount > 0 && (
            <div className="checkout-savings">
              <span>Product savings</span><strong>− PKR {pricing.productDiscount}</strong>
            </div>
          )}
          {pricing.orderDiscountPercent > 0 && (
            <div className="checkout-savings">
              <span>Order discount ({pricing.orderDiscountPercent}%)</span>
              <strong>− PKR {pricing.orderDiscountAmount}</strong>
            </div>
          )}
          <div>
            <span>Shipping</span>
            <strong>{pricing.shippingFee ? `PKR ${pricing.shippingFee}` : 'Free'}</strong>
          </div>
          <div className="summary-total">
            <h4>Total: PKR {pricing.totalPrice}</h4>
          </div>
        </div>
      </div>
    );
  };

  if (!isAuthenticated) return null;

  return (
    <Elements stripe={stripePromise}>
      <div className="checkout-container">
        <h2>Checkout Details</h2>

        {/* Cart Summary */}
        {renderCartSummary()}

        {/* REMOVED the outer form tag for card payments */}
        {checkoutData.paymentMethod === "cod" ? (
          <form onSubmit={handleSubmit} className="checkout-form">
            {/* Customer Info */}
            <div className="form-section">
              <h3>Customer Information</h3>
              <label>
                Full Name:
                <input
                  type="text"
                  name="name"
                  value={checkoutData.name}
                  onChange={handleChange}
                  required
                />
              </label>

              <label>
                Phone Number:
                <input
                  type="tel"
                  name="phone"
                  value={checkoutData.phone}
                  onChange={handleChange}
                  required
                  pattern="[0-9]{11}"
                  title="Please enter a valid 11-digit phone number"
                />
              </label>

              <label>
                Address:
                <textarea
                  name="address"
                  value={checkoutData.address}
                  onChange={handleChange}
                  required
                  minLength="10"
                ></textarea>
              </label>

              <label>
                City:
                <input
                  type="text"
                  name="city"
                  value={checkoutData.city}
                  onChange={handleChange}
                  required
                />
              </label>
            </div>

            {/* Payment Section */}
            <div className="form-section">
              <h3>Payment Method</h3>
              <div className="payment-options">
                <label className="radio-option">
                  <input
                    type="radio"
                    name="paymentMethod"
                    value="cod"
                    checked={checkoutData.paymentMethod === "cod"}
                    onChange={handleChange}
                  />
                  <span className="radio-custom"></span>
                  Cash on Delivery
                </label>
                <label className="radio-option">
                  <input
                    type="radio"
                    name="paymentMethod"
                    value="card"
                    checked={checkoutData.paymentMethod === "card"}
                    onChange={handleChange}
                    disabled={!stripeConfigured}
                  />
                  <span className="radio-custom"></span>
                  Credit/Debit Card {!stripeConfigured && '(currently unavailable)'}
                </label>
              </div>
              {!stripeConfigured && (
                <p className="payment-note" role="status">
                  Card payments are not configured. You can still place a Cash on Delivery order.
                </p>
              )}
            </div>

            <button 
              type="submit" 
              className={`checkout-btn ${isProcessing ? 'processing' : ''}`}
              disabled={isProcessing || storeSettingsLoading || Boolean(storeSettingsError)}
            >
              {isProcessing ? (
                <>
                  <span className="spinner"></span>
                  Processing...
                </>
              ) : (
                `Place Order - PKR ${pricing.totalPrice}`
              )}
            </button>
          </form>
        ) : (
          //  SEPARATE form structure for card payments
          <div className="checkout-form">
            {/* Customer Info */}
            <div className="form-section">
              <h3>Customer Information</h3>
              <label>
                Full Name:
                <input
                  type="text"
                  name="name"
                  value={checkoutData.name}
                  onChange={handleChange}
                  required
                />
              </label>

              <label>
                Phone Number:
                <input
                  type="tel"
                  name="phone"
                  value={checkoutData.phone}
                  onChange={handleChange}
                  required
                  pattern="[0-9]{11}"
                  title="Please enter a valid 11-digit phone number"
                />
              </label>

              <label>
                Address:
                <textarea
                  name="address"
                  value={checkoutData.address}
                  onChange={handleChange}
                  required
                  minLength="10"
                ></textarea>
              </label>

              <label>
                City:
                <input
                  type="text"
                  name="city"
                  value={checkoutData.city}
                  onChange={handleChange}
                  required
                />
              </label>
            </div>

            {/* Payment Section */}
            <div className="form-section">
              <h3>Payment Method</h3>
              <div className="payment-options">
                <label className="radio-option">
                  <input
                    type="radio"
                    name="paymentMethod"
                    value="cod"
                    checked={checkoutData.paymentMethod === "cod"}
                    onChange={handleChange}
                  />
                  <span className="radio-custom"></span>
                  Cash on Delivery
                </label>
                <label className="radio-option">
                  <input
                    type="radio"
                    name="paymentMethod"
                    value="card"
                    checked={checkoutData.paymentMethod === "card"}
                    onChange={handleChange}
                    disabled={!stripeConfigured}
                  />
                  <span className="radio-custom"></span>
                  Credit/Debit Card {!stripeConfigured && '(currently unavailable)'}
                </label>
              </div>
              {!stripeConfigured && (
                <p className="payment-note" role="status">
                  Card payments are not configured. You can still place a Cash on Delivery order.
                </p>
              )}
            </div>

            {/* Conditional Card Payment Fields */}
            {checkoutData.paymentMethod === "card" && (
              <div className="form-section card-details">
                <h3>Card Details</h3>
                <p className="payment-note">
                  Your payment will be processed securely using Stripe Elements.
                </p>
                
                {/* Card Holder Name Input */}
                <div className="stripe-element-group">
                  <label>Card Holder Name</label>
                  <input
                    type="text"
                    name="cardHolder"
                    value={checkoutData.cardHolder}
                    onChange={handleChange}
                    placeholder="John Doe"
                    required
                    className={cardErrors.cardHolder ? 'error' : ''}
                  />
                  {cardErrors.cardHolder && <span className="error-message">{cardErrors.cardHolder}</span>}
                </div>
                
                {/* Stripe Elements Form */}
                <StripeCardForm 
                  checkoutData={checkoutData}
                  totalAmount={pricing.totalPrice}
                  onPaymentSuccess={handleStripePaymentSuccess}
                  onPaymentError={handleStripePaymentError}
                  disabled={storeSettingsLoading || Boolean(storeSettingsError)}
                />

                <div className="card-security">
                  <div className="security-badge">
                    <span className="lock-icon">🔒</span>
                    <span>Secure SSL Encryption</span>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Alert Toast */}
        {showAlert && (
          <div className={`alert-toast ${alertType}`}
            onClick={(e) => e.stopPropagation()} // Prevent closing when clicking on toast
          >
            <div className="alert-icon">
              {alertType === "success" ? "✓" : "!"}
            </div>
            <div className="alert-content">
              <h4 className="alert-title">
                {alertType === "success" ? "Success!" : "Error!"}
              </h4>
              <p className="alert-message">{alertMessage}</p>
            </div>
            <button 
              className="alert-toast-close" 
              onClick={closeAlert}
            >
              ×
            </button>
          </div>
        )}
      </div>
    </Elements>
  );
};

export default CheckoutPage;