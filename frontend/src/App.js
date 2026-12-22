import { useEffect, useState } from 'react';
import Navbar from './components/navbar/navbar';
import { Route, Routes, useLocation } from 'react-router-dom';
import Shop from './pages/Shop';
import ProductCatalog from './pages/ProductCatalog';
import Product from './pages/Product';
import Cart from './pages/Cart';
import LoginSinup from './pages/LoginSinup';
import VerifyEmail from './pages/VerifyEmail';
import ResetPassword from './pages/ResetPassword';
import Footer from './components/Footer/Footer';
import CheckoutPage from './pages/CheckoutPage';
import MyOrdersPage from './pages/MyOrdersPage';
import SettingsPage from './pages/SettingsPage';
import SuccessPage from './pages/SuccessPage';
import { ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import './responsive.css';
import './theme.css';

function App() {
  const [theme, setTheme] = useState(() => localStorage.getItem('storefront-theme-v2') || 'light');
  const location = useLocation();
  const isPasswordResetPage = location.pathname === '/reset-password';

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('storefront-theme-v2', theme);
  }, [theme]);

  const toggleTheme = () => setTheme((current) => current === 'light' ? 'dark' : 'light');

  return (
    <div>
      {!isPasswordResetPage && <Navbar theme={theme} onThemeToggle={toggleTheme} />}
      <Routes>
        <Route path="/" element={<Shop />} />
        <Route path="/shop" element={<ProductCatalog />} />
        <Route path="/product" element={<Product />} />
        <Route path="/product/:productId" element={<Product />} />
        <Route path="/:productId" element={<Product />} />
        <Route path="/cart" element={<Cart />} />
        <Route path="/login" element={<LoginSinup />} />
        <Route path="/verify-email" element={<VerifyEmail />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="/checkout" element={<CheckoutPage />} />
        <Route path="/myorders" element={<MyOrdersPage />} />
        <Route path="/settings" element={<SettingsPage theme={theme} onThemeToggle={toggleTheme} />} />
        <Route path="/success" element={<SuccessPage />} />
      </Routes>
      {!isPasswordResetPage && <Footer />}
      <ToastContainer position="top-center" autoClose={3000} theme={theme} />
    </div>
  );
}

export default App;
