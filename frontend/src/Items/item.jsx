import React, { useContext, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import './item.css';
import { Link } from 'react-router-dom';
import { FiArrowUpRight, FiEye, FiShoppingBag, FiStar, FiX } from 'react-icons/fi';
import { toast } from 'react-toastify';
import { ShopContext } from '../context/ShopContext';
import { getProductOptions } from '../utils/catalog';
import { getProductDiscountPercent } from '../utils/cart';

const Item = (props) => {
  const { all_products, addToCart } = useContext(ShopContext);
  const product = all_products.find((entry) => entry.id === Number(props.id)) || props;
  const discountPercent = getProductDiscountPercent(product.old_price, product.new_price);
  const options = useMemo(() => getProductOptions(product), [product]);
  const hasSelectableOptions = Boolean(product.variants?.length || product.sizes?.length);
  const [quickViewOpen, setQuickViewOpen] = useState(false);
  const [selectedOption, setSelectedOption] = useState('');
  const [addingToCart, setAddingToCart] = useState(false);

  useEffect(() => {
    setSelectedOption(
      hasSelectableOptions
        ? options.length === 1 ? options[0].label : ''
        : 'default'
    );
  }, [hasSelectableOptions, options, product.id]);

  useEffect(() => {
    if (!quickViewOpen) return undefined;

    const previousOverflow = document.body.style.overflow;
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setQuickViewOpen(false);
    };
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', closeOnEscape);

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [quickViewOpen]);

  const inquiryOnly = product.purchase_mode === 'inquiry';
  const hasStock = product.available !== false && (
    hasSelectableOptions
      ? options.length > 0
      : product.stock === undefined || Number(product.stock) > 0
  );

  const handleQuickAdd = async () => {
    if (hasSelectableOptions && !selectedOption) {
      toast.warning('Please select an available option');
      return;
    }

    setAddingToCart(true);
    try {
      await addToCart(product.id, hasSelectableOptions ? selectedOption : 'default');
      toast.success(`${product.name} added to your cart`);
      setQuickViewOpen(false);
    } catch (error) {
      toast.error(error.message || 'Could not add this product to your cart');
    } finally {
      setAddingToCart(false);
    }
  };

  return (
    <div className="item">
      <Link
        to={`/product/${product.id}`}
        className="item-image-link"
        onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
      >
        <img loading="lazy" decoding="async" src={product.image} alt={product.name} />
        {discountPercent > 0 && <span className="item-discount-badge">{discountPercent}% off</span>}
        {product.modelUrl && <span className="item-model-badge">3D view</span>}
      </Link>
      <button
        type="button"
        className="item-quickview-trigger"
        aria-label={`Quick view ${product.name}`}
        onClick={() => setQuickViewOpen(true)}
      >
        <FiEye aria-hidden="true" />
        <span>Quick view</span>
      </button>
      <p className="item-name">{product.name}</p>
      {Number(product.reviewsCount) > 0 && (
        <div className="item-rating" aria-label={`${Number(product.averageRating).toFixed(1)} out of 5 from ${product.reviewsCount} reviews`}>
          <FiStar aria-hidden="true" />
          <span>{Number(product.averageRating).toFixed(1)}</span>
          <span className="item-review-count">({product.reviewsCount})</span>
        </div>
      )}
      <div className="item-prices">
        <div className="item-price-new">PKR {product.new_price}</div>
        {Number(product.old_price) > Number(product.new_price) && (
          <div className="item-price-old">PKR {product.old_price}</div>
        )}
      </div>

      {quickViewOpen && createPortal(
        <div
          className="item-quickview-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setQuickViewOpen(false);
          }}
        >
          <section
            className="item-quickview-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby={`quick-view-title-${product.id}`}
          >
            <button
              type="button"
              className="item-quickview-close"
              aria-label="Close quick view"
              onClick={() => setQuickViewOpen(false)}
            >
              <FiX aria-hidden="true" />
            </button>
            <div className="item-quickview-image">
              <img src={product.image} alt={product.name} />
            </div>
            <div className="item-quickview-content">
              <p className="item-quickview-eyebrow">QUICK VIEW / MATRIX EDIT</p>
              <h2 id={`quick-view-title-${product.id}`}>{product.name}</h2>
              {Number(product.reviewsCount) > 0 && (
                <div className="item-rating">
                  <FiStar aria-hidden="true" />
                  <span>{Number(product.averageRating).toFixed(1)}</span>
                  <span className="item-review-count">({product.reviewsCount} reviews)</span>
                </div>
              )}
              <div className="item-quickview-price">
                <strong>PKR {product.new_price}</strong>
                {Number(product.old_price) > Number(product.new_price) && (
                  <>
                    <s>PKR {product.old_price}</s>
                    <span>{discountPercent}% off</span>
                  </>
                )}
              </div>
              <p className="item-quickview-description">
                {product.description || 'A thoughtful find, ready to make everyday life a little better.'}
              </p>
              {hasSelectableOptions && (
                <div className="item-quickview-options">
                  <p>{product.variants?.length ? 'Choose an option' : 'Select size'}</p>
                  <div>
                    {options.map((option) => (
                      <button
                        key={option.label}
                        type="button"
                        className={selectedOption === option.label ? 'selected' : ''}
                        aria-pressed={selectedOption === option.label}
                        onClick={() => setSelectedOption(option.label)}
                      >
                        {option.label}
                      </button>
                    ))}
                  </div>
                  {!options.length && <span>This product is currently out of stock.</span>}
                </div>
              )}
              <div className="item-quickview-actions">
                {inquiryOnly ? (
                  <a
                    className="item-quickview-add"
                    href={`mailto:saifibr2004@gmail.com?subject=${encodeURIComponent(`Inquiry about ${product.name}`)}`}
                  >
                    Contact us about this item
                  </a>
                ) : (
                  <button
                    type="button"
                    className="item-quickview-add"
                    onClick={handleQuickAdd}
                    disabled={!hasStock || addingToCart || (hasSelectableOptions && !selectedOption)}
                  >
                    <FiShoppingBag aria-hidden="true" />
                    {addingToCart ? 'Adding…' : hasStock ? 'Add to cart' : 'Out of stock'}
                  </button>
                )}
                <Link
                  className="item-quickview-details"
                  to={`/product/${product.id}`}
                  onClick={() => setQuickViewOpen(false)}
                >
                  View full details <FiArrowUpRight aria-hidden="true" />
                </Link>
              </div>
            </div>
          </section>
        </div>,
        document.body
      )}
    </div>
  );
};

export default Item;
