import React, { useEffect } from "react";
import axios from "axios";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { apiUrl } from '../api';

const SuccessPage = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  useEffect(() => {
    const verifyPayment = async () => {
      const sessionId = searchParams.get("session_id");
      const token = localStorage.getItem("auth-token");

      if (!sessionId || !token) {
        console.error("Missing session ID or token");
        navigate("/");
        return;
      }

      try {
        const response = await axios.post(
          apiUrl('/verify-payment'),
          { sessionId },
          { headers: { "auth-token": token } }
        );

        if (response.data.success) {
          console.log("Payment verified:", response.data.order);
          setTimeout(() => {
            window.location.assign("/");
          }, 2000);
        } else {
          navigate('/checkout', {
            replace: true,
            state: { paymentError: response.data.message || 'Payment could not be verified' },
          });
        }
      } catch (error) {
        console.error(" Error verifying payment:", error);
        navigate('/checkout', {
          replace: true,
          state: {
            paymentError: error.response?.data?.message || error.message || 'Payment verification failed',
          },
        });
      }
    };

    verifyPayment();
  }, [navigate, searchParams]);

  return (
    <main className="payment-success-page" role="status">
      <section className="payment-success-card">
        <span className="payment-success-mark" aria-hidden="true">✓</span>
        <p className="payment-success-eyebrow">PAYMENT RECEIVED</p>
        <h1>Thank you for your order.</h1>
        <p>We’re verifying your payment and preparing your order details.</p>
        <div className="payment-success-actions">
          <Link to="/myorders">Track your order</Link>
          <Link to="/shop">Continue shopping</Link>
        </div>
      </section>
    </main>
  );
};

export default SuccessPage;
