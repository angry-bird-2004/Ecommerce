import React, { useEffect } from "react";
import axios from "axios";
import { useNavigate, useSearchParams } from "react-router-dom";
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
    <div style={{ textAlign: "center", marginTop: "120px" }}>
      <h2> Payment Successful!</h2>
      <p>Verifying your order and redirecting to shop...</p>
    </div>
  );
};

export default SuccessPage;
