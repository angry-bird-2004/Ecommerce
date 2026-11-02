import React, { useContext } from 'react';
import { ImCross } from "react-icons/im";
import './CartItems.css';
import { ShopContext } from '../../context/ShopContext';
import { useNavigate } from "react-router-dom";
import { toast } from 'react-toastify';
import { parseCartKey } from '../../utils/cart';

const CartItems = () => {
  const {
    all_products: all_product,
    cartItems,
    productsError,
    productsLoading,
    loadProducts,
    addToCart,
    removeFromToCart,
    deleteFromCart,
    getTotalCartAmount,
  } = useContext(ShopContext);
  const navigate = useNavigate();
  const [updatingCartKey, setUpdatingCartKey] = React.useState('');

  // Get cart items with size information
  const getCartItemsWithDetails = () => {
    const items = [];
    
    for (const [cartKey, quantity] of Object.entries(cartItems)) {
      if (quantity > 0) {
        const parsedKey = parseCartKey(cartKey);
        const product = parsedKey && all_product.find((entry) => entry.id === parsedKey.productId);
        
        if (product) {
          items.push({
            cartKey,
            product,
            variant: parsedKey.option,
            variantLabel: parsedKey.option === 'default' ? 'Standard' : parsedKey.option,
            quantity,
            total: product.new_price * quantity
          });
        }
      }
    }
    
    return items;
  };

  const cartItemsWithDetails = getCartItemsWithDetails();

  return (
    <div className='cartitems'>
      {productsLoading ? (
        <div className="cart-loading" aria-label="Loading cart">
          <div className="cart-skeleton" />
          <div className="cart-skeleton" />
          <div className="cart-skeleton" />
        </div>
      ) : (
      <>
      {productsError && (
        <div className="cart-empty" role="status">
          <p>{productsError}</p>
          <button type="button" onClick={loadProducts} className="continue-shopping-btn">Retry live products</button>
        </div>
      )}
      <div className="cart-item-format-main">
        <p>Product</p>
        <p>Title</p>
        <p>Option</p>
        <p>Price</p>
        <p>Quantity</p>
        <p>Total</p>
        <p>Remove</p>
      </div>
      <hr />
      
      {cartItemsWithDetails.length === 0 ? (
        <div className="cart-empty">
          <p>Your cart is empty</p>
          <button onClick={() => navigate("/")} className="continue-shopping-btn">
            Continue Shopping
          </button>
        </div>
      ) : (
        cartItemsWithDetails.map((item) => (
          <div key={item.cartKey}>
            <div className="cartitem-format">
              <img loading="lazy" decoding="async" src={item.product.image} alt={item.product.name} className='carticon-product-icon' />
              <p>{item.product.name}</p>
              <p className="cart-item-size-display">{item.variantLabel}</p>
              <p>PKR {item.product.new_price}</p>
              <div className="cart-quantity-control" role="group" aria-label={`Quantity for ${item.product.name}`}>
                <button
                  type="button"
                  aria-label={`Decrease ${item.product.name} quantity`}
                  disabled={Boolean(updatingCartKey)}
                  onClick={async () => {
                    setUpdatingCartKey(item.cartKey);
                    try {
                      await removeFromToCart(item.product.id, item.variant);
                    } catch (error) {
                      toast.error(error.message || 'Could not update your cart');
                    } finally {
                      setUpdatingCartKey('');
                    }
                  }}
                >
                  −
                </button>
                <span className="cartitems-quantity" aria-live="polite">{item.quantity}</span>
                <button
                  type="button"
                  aria-label={`Increase ${item.product.name} quantity`}
                  disabled={Boolean(updatingCartKey)}
                  onClick={async () => {
                    setUpdatingCartKey(item.cartKey);
                    try {
                      await addToCart(item.product.id, item.variant);
                    } catch (error) {
                      toast.error(error.message || 'Could not update your cart');
                    } finally {
                      setUpdatingCartKey('');
                    }
                  }}
                >
                  +
                </button>
              </div>
              <p>PKR {item.total}</p>
              <button
                type="button"
                className="cart-remove-button"
                disabled={Boolean(updatingCartKey)}
                onClick={async () => {
                  setUpdatingCartKey(item.cartKey);
                  try {
                    await deleteFromCart(item.product.id, item.variant);
                    toast.info(`${item.product.name} removed from your cart`);
                  } catch (error) {
                    toast.error(error.message || 'Could not update your cart');
                  } finally {
                    setUpdatingCartKey('');
                  }
                }}
                aria-label={`Remove ${item.product.name}, ${item.variantLabel}`}
                title="Remove item"
              >
                <ImCross aria-hidden="true" />
              </button>
            </div>
            <hr />
          </div>
        ))
      )}
      
      <div className="cartitem-down">
        <div className="cartitem-total">
          <h1>Cart Total</h1>
          <div>
            <div className="cartitem-total-item">
              <p>SUBTOTAL</p>
              <p>PKR {getTotalCartAmount()}</p>
            </div>
            <hr />
            <div className="cartitem-total-item">
              <p>Shipping</p>
              <p>Free</p>
            </div>
            <hr />
            <div className="cartitem-total-item">
              <h3>Total</h3>
              <h3>PKR {getTotalCartAmount()}</h3>
            </div>
          </div>
          <button 
            onClick={() => navigate(
              localStorage.getItem('auth-token') ? '/checkout' : '/login',
              localStorage.getItem('auth-token') ? undefined : { state: { from: '/checkout' } }
            )}
            disabled={cartItemsWithDetails.length === 0}
          >
            Proceed To Checkout
          </button>
        </div>
      </div>
      </>
      )}
    </div>
  );
};

export default CartItems;