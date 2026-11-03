import React, { createContext, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { apiUrl } from '../api';
import {
  calculateCartPricing,
  decreaseCartItem,
  getCartAmount,
  getCartItemCount,
  makeCartKey,
  normalizeCart,
  removeCartItem,
} from '../utils/cart';
import { getProductOptions } from '../utils/catalog';
export const ShopContext = createContext();

const getDefaultCart = () => {
  const savedCart = localStorage.getItem('cartItems');

  if (!savedCart) {
    return {};
  }

  try {
    const parsed = JSON.parse(savedCart);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? normalizeCart(parsed)
      : {};
  } catch (error) {
    localStorage.removeItem('cartItems');
    return {};
  }
};

const ShopContextProvider = (props) => {
  const [all_product, setAll_Product] = useState([]);
  const [productsLoading, setProductsLoading] = useState(true);
  const [productsError, setProductsError] = useState('');
  const [categories, setCategories] = useState([]);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [categoriesError, setCategoriesError] = useState('');
  const [storeSettings, setStoreSettings] = useState({
    shippingFee: 0,
    freeShippingThreshold: 0,
    orderDiscountPercent: 0,
  });
  const [storeSettingsLoading, setStoreSettingsLoading] = useState(true);
  const [storeSettingsError, setStoreSettingsError] = useState('');
  const [cartItems, setCartItems] = useState(getDefaultCart);
  const cartRevision = useRef(0);

  const loadProducts = useCallback(async () => {
    setProductsLoading(true);
    setProductsError('');
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 7000);

    try {
      const response = await fetch(apiUrl('/allproducts'), { signal: controller.signal });
      if (!response.ok) {
        throw new Error(`Products request failed (${response.status})`);
      }

      const data = await response.json();
      if (!Array.isArray(data)) {
        throw new Error('The products response was not a list');
      }

      if (data.length === 0) {
        setAll_Product([]);
        return;
      }

      setAll_Product(data);
    } catch (error) {
      const timedOut = error.name === 'AbortError';
      if (!timedOut) {
        console.error('Error fetching products:', error);
      }

      setAll_Product([]);
      setProductsError(
        timedOut
          ? 'The product server did not respond in time. Check the database connection and retry.'
          : 'Live products are temporarily unavailable. Check the server connection and retry.'
      );
    } finally {
      clearTimeout(timeoutId);
      setProductsLoading(false);
    }
  }, []);

  const loadCategories = useCallback(async () => {
    setCategoriesLoading(true);
    setCategoriesError('');
    try {
      const response = await fetch(apiUrl('/categories'));
      const data = await response.json();
      if (!response.ok || !data.success || !Array.isArray(data.categories)) {
        throw new Error(data.message || `Categories request failed (${response.status})`);
      }
      setCategories(data.categories);
    } catch (error) {
      console.error('Error fetching categories:', error);
      setCategoriesError(error.message || 'Could not load categories');
    } finally {
      setCategoriesLoading(false);
    }
  }, []);

  const loadStoreSettings = useCallback(async () => {
    setStoreSettingsLoading(true);
    setStoreSettingsError('');
    try {
      const response = await fetch(apiUrl('/store-settings'));
      const data = await response.json();
      const settings = data?.settings;
      if (!response.ok || !data.success ||
          !Number.isFinite(Number(settings?.shippingFee)) || Number(settings.shippingFee) < 0 ||
          !Number.isFinite(Number(settings?.freeShippingThreshold)) || Number(settings.freeShippingThreshold) < 0 ||
          !Number.isFinite(Number(settings?.orderDiscountPercent)) ||
          Number(settings.orderDiscountPercent) < 0 || Number(settings.orderDiscountPercent) > 100) {
        throw new Error(data.message || `Store settings request failed (${response.status})`);
      }
      setStoreSettings({
        shippingFee: Number(settings.shippingFee),
        freeShippingThreshold: Number(settings.freeShippingThreshold),
        orderDiscountPercent: Number(settings.orderDiscountPercent),
      });
    } catch (error) {
      console.error('Error fetching store settings:', error);
      setStoreSettingsError(error.message || 'Could not load shipping and discount settings');
    } finally {
      setStoreSettingsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProducts();
    loadCategories();
    loadStoreSettings();

    if (localStorage.getItem('auth-token')) {
      const requestRevision = cartRevision.current;
      fetch(apiUrl('/getcart'), {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'auth-token': localStorage.getItem('auth-token'),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({}),
      })
        .then((response) => {
          if (!response.ok) {
            throw new Error(`Cart request failed (${response.status})`);
          }
          return response.json();
        })
        .then((data) => {
          if (!data || typeof data !== 'object' || Array.isArray(data) || data.success === false) {
            throw new Error(data?.message || 'The cart response was invalid');
          }
          if (cartRevision.current === requestRevision) {
            setCartItems(normalizeCart(data));
          }
        })
        .catch((error) => console.error('Error fetching cart:', error));
    }
  }, [loadCategories, loadProducts, loadStoreSettings]);

  useEffect(() => {
    localStorage.setItem('cartItems', JSON.stringify(normalizeCart(cartItems)));
  }, [cartItems]);

  const addToCart = useCallback(async (itemId, variant = 'default') => {
    cartRevision.current += 1;
    const option = variant || 'default';
    const cartKey = makeCartKey(itemId, option);
    const product = all_product.find((entry) => entry.id === Number(itemId));
    if (product?.purchase_mode === 'inquiry') {
      throw new Error('Contact us about this product before adding it to your cart');
    }
    const productOptions = product ? getProductOptions(product) : [];
    const selectedOption = productOptions.find((entry) => entry.label === option);
    const hasOptions = Boolean(product?.variants?.length || product?.sizes?.length);
    const existingQuantity = cartItems[cartKey] || 0;

    if ((hasOptions && !selectedOption) || (!hasOptions && option !== 'default')) {
      throw new Error('That product option is not available');
    }
    if (selectedOption && Number.isFinite(selectedOption.stock) &&
        existingQuantity + 1 > selectedOption.stock) {
      throw new Error(selectedOption.stock > 0
        ? `Only ${selectedOption.stock} available for ${option}`
        : `${option} is out of stock`);
    }
    if (!hasOptions && product && Number.isFinite(product.stock) &&
        existingQuantity + 1 > product.stock) {
      throw new Error(product.stock > 0
        ? `Only ${product.stock} available`
        : 'This product is out of stock');
    }

    const token = localStorage.getItem('auth-token');
    if (token) {
      const response = await fetch(apiUrl('/addtocart'), {
        method: 'POST',
        headers: {
          Accept: 'application/form-data',
          'auth-token': token,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ itemId, variant: option }),
      });
      const data = await response.json();
      if (!response.ok || data.success === false) {
        throw new Error(data.message || 'Could not add this product to your cart');
      }
    }

    setCartItems((prev) => {
      const newCart = normalizeCart(prev);
      newCart[cartKey] = (newCart[cartKey] || 0) + 1;
      return newCart;
    });
  }, [all_product, cartItems]);

  const removeFromToCart = useCallback(async (itemId, variant = 'default') => {
    cartRevision.current += 1;
    const option = variant || 'default';
    const cartKey = makeCartKey(itemId, option);

    const token = localStorage.getItem('auth-token');
    if (token) {
      const response = await fetch(apiUrl('/decreasecart'), {
        method: 'POST',
        headers: {
          Accept: 'application/form-data',
          'auth-token': token,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ itemId, variant: option }),
      });
      const data = await response.json();
      if (!response.ok || data.success === false) {
        throw new Error(data.message || 'Could not update this product quantity');
      }
    }

    setCartItems((prev) => {
      return decreaseCartItem(prev, cartKey);
    });
  }, []);

  const deleteFromCart = useCallback(async (itemId, variant = 'default') => {
    cartRevision.current += 1;
    const option = variant || 'default';
    const cartKey = makeCartKey(itemId, option);
    const token = localStorage.getItem('auth-token');

    if (token) {
      const response = await fetch(apiUrl('/removefromcart'), {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'auth-token': token,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ itemId, variant: option }),
      });
      const data = await response.json();

      if (!response.ok || data.success === false) {
        throw new Error(data.message || 'Could not remove this product from your cart');
      }
    }

    setCartItems((prev) => removeCartItem(prev, cartKey));
  }, []);

  const clearCart = useCallback(() => {
    cartRevision.current += 1;
    setCartItems({});
    localStorage.removeItem('cartItems');
  }, []);

  const syncCart = useCallback(async (token, guestCart = cartItems) => {
    cartRevision.current += 1;
    const response = await fetch(apiUrl('/mergecart'), {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'auth-token': token,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ cartItems: normalizeCart(guestCart) }),
    });
    const contentType = response.headers.get('content-type') || '';
    const data = contentType.includes('application/json')
      ? await response.json()
      : { message: `Cart sync failed (${response.status})` };

    if (!response.ok || !data.success || !data.cart) {
      throw new Error(data.message || 'Could not sync your cart');
    }

    const normalized = normalizeCart(data.cart);
    setCartItems(normalized);
    localStorage.setItem('cartItems', JSON.stringify(normalized));
  }, [cartItems]);

  const getTotalCartAmount = useCallback(() => {
    return getCartAmount(cartItems, all_product);
  }, [all_product, cartItems]);

  const getCartPricing = useCallback(() => (
    calculateCartPricing(cartItems, all_product, storeSettings)
  ), [all_product, cartItems, storeSettings]);

  const getTotalCartItems = useCallback(() => {
    return getCartItemCount(normalizeCart(cartItems));
  }, [cartItems]);

  const debugCart = useCallback(() => {
    console.log('Current Cart Structure:', cartItems);
    console.log('All Products:', all_product);
  }, [all_product, cartItems]);

  const contextValue = useMemo(
    () => ({
      all_products: all_product,
      all_product,
      productsLoading,
      productsError,
      loadProducts,
      categories,
      categoriesLoading,
      categoriesError,
      loadCategories,
      storeSettings,
      storeSettingsLoading,
      storeSettingsError,
      loadStoreSettings,
      cartItems,
      addToCart,
      removeFromToCart,
      deleteFromCart,
      clearCart,
      syncCart,
      getTotalCartAmount,
      getCartPricing,
      getTotalCartItems,
      debugCart,
    }),
    [addToCart, all_product, cartItems, categories, categoriesError, categoriesLoading, clearCart, debugCart, deleteFromCart, getCartPricing, getTotalCartAmount, getTotalCartItems, loadCategories, loadProducts, loadStoreSettings, productsError, productsLoading, removeFromToCart, storeSettings, storeSettingsError, storeSettingsLoading, syncCart]
  );

  return <ShopContext.Provider value={contextValue}>{props.children}</ShopContext.Provider>;
};

export default ShopContextProvider;