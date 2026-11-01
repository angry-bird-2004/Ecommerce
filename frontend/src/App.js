import { useEffect, useState } from 'react';
import './App.css';
import Navbar from './components/navbar/navbar';
import { Route, Routes } from 'react-router-dom';
import Shop from './pages/Shop';
import Shopcategory from './pages/ShopCategorey';
import ProductCatalog from './pages/ProductCatalog';
import Product from './pages/Product';
import Cart from './pages/Cart';
import LoginSinup from './pages/LoginSinup';
import Footer from './components/Footer/Footer';
import men_banner from './components/Frontend_Assets/banner_mens.png';
import womens_banner from './components/Frontend_Assets/banner_women.png';
import kids_banner from './components/Frontend_Assets/banner_kids.png';
import CheckoutPage from './pages/CheckoutPage';
import MyOrdersPage from './pages/MyOrdersPage';
import SuccessPage from './pages/SuccessPage';
import { ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';

function App() {
  const [theme, setTheme] = useState(() => localStorage.getItem('theme') || 'light');

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('theme', theme);
  }, [theme]);

  return (
    <div>
      <Navbar
        theme={theme}
        onThemeToggle={() => setTheme((current) => current === 'light' ? 'dark' : 'light')}
      />
      <Routes>
        <Route path="/" element={<Shop />} />
        <Route path="/shop" element={<ProductCatalog />} />
        <Route path="/mens" element={<Shopcategory banner={men_banner} category="men" />} />
        <Route path="/womens" element={<Shopcategory banner={womens_banner} category="women" />} />
        <Route path="/kids" element={<Shopcategory banner={kids_banner} category="kids" />} />
        <Route path="/product" element={<Product />} />
        <Route path="/product/:productId" element={<Product />} />
        <Route path="/:productId" element={<Product />} />
        <Route path="/cart" element={<Cart />} />
        <Route path="/login" element={<LoginSinup />} />
        <Route path="/checkout" element={<CheckoutPage />} />
        <Route path="/myorders" element={<MyOrdersPage />} />
        <Route path="/success" element={<SuccessPage />} />
      </Routes>
      <Footer />
      <ToastContainer position="top-center" autoClose={3000} theme={theme} />
    </div>
  );
}

export default App;
