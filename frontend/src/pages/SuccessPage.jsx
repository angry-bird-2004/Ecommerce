import React, { useContext, useEffect } from "react";
import axios from "axios";
import { useNavigate, useSearchParams } from "react-router-dom";
import { apiUrl } from '../api';
import { ShopContext } from '../context/ShopContext';

const SuccessPage = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { clearCart } = useContext(ShopContext);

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
          // Redirect to main shop page after short delay
          clearCart();
          setTimeout(() => {
            navigate("/");
          }, 2000);
        } else {
          console.warn("Payment not completed:", response.data.message);
          navigate("/cancel");
        }
      } catch (error) {
        console.error(" Error verifying payment:", error);
        navigate("/cancel");
      }
    };

    verifyPayment();
  }, [clearCart, navigate, searchParams]);

  return (
    <div style={{ textAlign: "center", marginTop: "120px" }}>
      <h2> Payment Successful!</h2>
      <p>Verifying your order and redirecting to shop...</p>
    </div>
  );
};

export default SuccessPage;
