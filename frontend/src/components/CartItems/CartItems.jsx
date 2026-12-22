import React, { useContext } from 'react';
import { ImCross } from "react-icons/im";
import './CartItems.css';
import { ShopContext } from '../../context/ShopContext';
import { useNavigate } from "react-router-dom";
import { toast } from 'react-toastify';
import { getCartItemsWithDetails } from '../../utils/cart';

const CartItems = () => {
  const {
    all_products: allProducts,
    cartItems,
    productsError,
    productsLoading,
    loadProducts,
    loadStoreSettings,
    addToCart,
    removeFromToCart,
    deleteFromCart,
    getCartPricing,
    storeSettingsLoading,
    storeSettingsError,
  } = useContext(ShopContext);
  const navigate = useNavigate();
  const [updatingCartKey, setUpdatingCartKey] = React.useState('');

  const runCartAction = async (cartKey, action) => {
    setUpdatingCartKey(cartKey);
    try {
      await action();
    } catch (error) {
      toast.error(error?.message || 'Could not update your cart');
    } finally {
      setUpdatingCartKey('');
    }
  };

  const cartItemsWithDetails = getCartItemsWithDetails(cartItems, allProducts);
  const hasUnavailableItems = cartItemsWithDetails.some((item) => item.unavailable);
  const itemCount = cartItemsWithDetails.reduce((total, item) => total + item.quantity, 0);
  const pricing = getCartPricing();

  return (
    <div className='cartitems'>
      <header className="cart-page-heading">
        <p>YOUR BAG / CHECKOUT</p>
        <h1>Your shopping cart <span>({itemCount} {itemCount === 1 ? 'item' : 'items'})</span></h1>
      </header>
      {productsLoading ? (
        <div className="cart-loading" aria-label="Loading cart">
          <div className="cart-skeleton" />
          <div className="cart-skeleton" />
          <div className="cart-skeleton" />
        </div>
      ) : (
      <>
      <div className="cart-page-layout">
      <div className="cart-lines">
      {productsError && (
        <div className="cart-empty" role="status">
          <p>{productsError}</p>
          <button type="button" onClick={loadProducts} className="continue-shopping-btn">Retry live products</button>
        </div>
      )}
      <div className="cart-item-format-main">
        <span aria-hidden="true" />
        <p>Product</p>
        <p>Quantity</p>
        <p>Total</p>
        <span aria-hidden="true" />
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
        <>
          {hasUnavailableItems && (
            <p className="cart-unavailable-notice" role="status">
              Remove unavailable items before continuing to checkout.
            </p>
          )}
          {cartItemsWithDetails.map((item) => {
            const itemName = item.product?.name || 'Unavailable product';
            const unavailableLabel = productsError
              ? 'Product details unavailable'
              : 'No longer available';

            return (
              <div key={item.cartKey} className="cart-item-row">
  <div className={`cartitem-format${item.unavailable ? ' cartitem-format-unavailable' : ''}`}>
    <div className="cart-item-media">
      {item.product ? (
        <img
          loading="lazy"
          decoding="async"
          src={item.product.image}
          alt={item.product.name}
          className="carticon-product-icon"
        />
      ) : (
        <div className="carticon-product-icon cart-unavailable-placeholder" aria-hidden="true">
          —
        </div>
      )}
    </div>

    <div className="cart-item-info">
      <p className="cart-item-title">{item.product?.name || unavailableLabel}</p>
      {item.variantLabel && (
        <span className="cart-item-size-display">{item.variantLabel}</span>
      )}
      <div className="cart-item-price-group">
        <span className="cart-item-price">
          {item.product ? `PKR ${item.product.new_price}` : '—'}
        </span>
        {item.product && Number(item.product.old_price) > Number(item.product.new_price) && (
          <span className="cart-item-old-price">PKR {item.product.old_price}</span>
        )}
      </div>
    </div>

    <div className="cart-item-qty">
      {item.product ? (
        <div className="cart-quantity-control" role="group" aria-label={`Quantity for ${itemName}`}>
          <button
            type="button"
            className="cart-qty-btn"
            aria-label={`Decrease ${itemName} quantity`}
            disabled={Boolean(updatingCartKey)}
            onClick={() =>
              runCartAction(item.cartKey, () => removeFromToCart(item.productId, item.variant))
            }
          >
            −
          </button>
          <span className="cartitems-quantity" aria-live="polite">
            {item.quantity}
          </span>
          <button
            type="button"
            className="cart-qty-btn"
            aria-label={`Increase ${itemName} quantity`}
            disabled={Boolean(updatingCartKey)}
            onClick={() =>
              runCartAction(item.cartKey, () => addToCart(item.productId, item.variant))
            }
          >
            +
          </button>
        </div>
      ) : (
        <span className="cartitems-quantity">{item.quantity}</span>
      )}
    </div>

    <div className="cart-item-subtotal">
      <span className="cart-mobile-label">Total</span>
      <span className="cart-subtotal-value">
        {item.product ? `PKR ${item.total}` : '—'}
      </span>
    </div>

    <button
      type="button"
      className="cart-remove-button"
      disabled={Boolean(updatingCartKey)}
      onClick={() =>
        runCartAction(item.cartKey, async () => {
          await deleteFromCart(item.productId, item.variant);
          toast.info(`${itemName} removed from your cart`);
        })
      }
      aria-label={`Remove ${itemName}, ${item.variantLabel}`}
      title="Remove item"
    >
      <ImCross aria-hidden="true" />
    </button>
  </div>
  <hr className="cart-item-divider" />
</div>
            );
          })}
        </>
      )}
      
      </div>
      <div className="cartitem-down">
        <div className="cartitem-total">
          <h1>Order Total</h1>
          {storeSettingsError && (
              <div className="cart-pricing-error" role="alert">
                <span>{storeSettingsError}</span>
                <button type="button" onClick={loadStoreSettings} disabled={storeSettingsLoading}>
                  {storeSettingsLoading ? 'Retrying…' : 'Retry'}
                </button>
              </div>
          )}
          <div>
              <div className="cartitem-total-item">
              <p>SUBTOTAL</p>
              <p>PKR {pricing.subtotal}</p>
              </div>
              <hr />
              {pricing.productDiscount > 0 && (
                <>
                  <div className="cartitem-total-item cart-discount-total">
                    <p>Product savings</p>
                    <p>− PKR {pricing.productDiscount}</p>
                  </div>
                  <hr />
                </>
              )}
              {pricing.orderDiscountPercent > 0 && (
                <>
                  <div className="cartitem-total-item cart-discount-total">
                    <p>Order discount ({pricing.orderDiscountPercent}%)</p>
                    <p>− PKR {pricing.orderDiscountAmount}</p>
                  </div>
                  <hr />
                </>
              )}
              <div className="cartitem-total-item">
                <p>Shipping</p>
                <p>{pricing.shippingFee ? `PKR ${pricing.shippingFee}` : 'Free'}</p>
              </div>
            <hr />
            <div className="cartitem-total-item">
              <h3>Total</h3>
              <h3>PKR {pricing.totalPrice}</h3>
            </div>
          </div>
          <button 
            onClick={() => navigate(
              localStorage.getItem('auth-token') ? '/checkout' : '/login',
              localStorage.getItem('auth-token') ? undefined : { state: { from: '/checkout' } }
            )}
            disabled={
              cartItemsWithDetails.length === 0 ||
              hasUnavailableItems ||
              Boolean(productsError) ||
              storeSettingsLoading ||
              Boolean(storeSettingsError)
            }
          >
            Proceed To Checkout
          </button>
        </div>
      </div>
      </div>
      </>
      )}
    </div>
  );
};

export default CartItems;