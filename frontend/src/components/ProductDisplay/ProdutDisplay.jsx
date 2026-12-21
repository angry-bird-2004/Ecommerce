import React, { useContext, useEffect, useMemo, useState } from 'react'
import './ProdutDisplay.css'
import star_icon from '../Frontend_Assets/star_icon.png'
import star_dull_icon from '../Frontend_Assets/star_dull_icon.png'
import { ShopContext } from '../../context/ShopContext'
import { toast } from 'react-toastify';
import { getProductOptions } from '../../utils/catalog';
import { getProductDiscountPercent } from '../../utils/cart';

const ProdutDisplay = (props) => {
    const { product } = props;
    const { addToCart } = useContext(ShopContext);
    const [selectedOption, setSelectedOption] = useState('');
    const [addingToCart, setAddingToCart] = useState(false);
    const options = useMemo(() => getProductOptions(product), [product]);
    const hasSelectableOptions = (product.variants?.length || 0) > 0 ||
        (product.sizes?.length || 0) > 0;
    const images = Array.isArray(product.images) && product.images.length
        ? product.images.filter((image) => typeof image === 'string' && image)
        : [product.image];
    const primaryImage = images[0] || product.image;
    const [activeImage, setActiveImage] = useState(primaryImage);
    const [showModel, setShowModel] = useState(Boolean(product.modelUrl));
    const [modelViewerReady, setModelViewerReady] = useState(false);
    const [modelLoadError, setModelLoadError] = useState(false);

    useEffect(() => {
        setActiveImage(primaryImage);
        setShowModel(Boolean(product.modelUrl));
        setModelLoadError(false);
    }, [product.id, primaryImage, product.modelUrl]);

    useEffect(() => {
        let active = true;
        setModelViewerReady(false);

        if (product.modelUrl) {
            import('@google/model-viewer')
                .then(() => {
                    if (active) setModelViewerReady(true);
                })
                .catch((error) => {
                    console.error('Could not load the 3D product viewer:', error);
                    if (active) {
                        setModelLoadError(true);
                        setShowModel(false);
                    }
                });
        }

        return () => { active = false; };
    }, [product.modelUrl]);

    useEffect(() => {
        setSelectedOption(hasSelectableOptions
            ? options.length === 1 ? options[0].label : ''
            : 'default');
    }, [hasSelectableOptions, options, product.id]);

    const handleAddToCart = async () => {
        if (hasSelectableOptions && !selectedOption) {
            toast.warning('Please select an available option');
            return;
        }

        setAddingToCart(true);
        
        try {
            await addToCart(product.id, selectedOption);
            toast.success(`${product.name} added to your cart`);
        } catch (error) {
            toast.error(error.message || 'Could not add this product to your cart');
        } finally {
            setAddingToCart(false);
        }
    };

    const inquiryOnly = product.purchase_mode === 'inquiry';
    const hasStock = hasSelectableOptions
        ? options.length > 0 && options.some((option) => option.stock === undefined || option.stock > 0)
        : product.stock === undefined || product.stock > 0;

    return (
        <div className='ProdutDisplay'>
            <div className="ProdutDisplay-left">
                <div className="ProdutDisplay-imglist">
                    {images.map((image, index) => (
                        <button
                            type="button"
                            key={`${image}-${index}`}
                            className={activeImage === image ? 'active' : ''}
                            onClick={() => {
                                setActiveImage(image);
                                setShowModel(false);
                            }}
                            aria-label={`Show product picture ${index + 1}`}
                            aria-pressed={activeImage === image}
                        >
                            <img loading="lazy" decoding="async" src={image} alt={`${product.name} ${index + 1}`} />
                        </button>
                    ))}
                </div>
                <div className="ProdutDisplay-img">
                    {product.modelUrl && modelViewerReady && !modelLoadError && (
                        <div className="product-view-controls" role="group" aria-label="Product view">
                            <button
                                type="button"
                                onClick={() => setShowModel(false)}
                                aria-pressed={!showModel}
                            >
                                Photos
                            </button>
                            <button
                                type="button"
                                onClick={() => setShowModel(true)}
                                aria-pressed={showModel}
                            >
                                3D view
                            </button>
                        </div>
                    )}
                    {showModel && product.modelUrl && modelViewerReady && !modelLoadError ? (
                        <model-viewer
                            className="ProdutDisplay-model-viewer"
                            src={product.modelUrl}
                            alt={`${product.name} 3D model`}
                            camera-controls
                            touch-action="pan-y"
                            shadow-intensity="1"
                            exposure="1"
                            onError={() => {
                                setModelLoadError(true);
                                setShowModel(false);
                            }}
                        />
                    ) : (
                        <img loading="eager" fetchPriority="high" className='ProdutDisplay-main-img' src={activeImage} alt={product.name} />
                    )}
                    {modelLoadError && (
                        <p className="product-model-error" role="status">
                            The 3D model could not be loaded. Showing product photos instead.
                        </p>
                    )}
                    {showModel && product.modelUrl && !modelViewerReady && !modelLoadError && (
                        <p className="product-model-error" role="status">Loading 3D viewer…</p>
                    )}
                </div>
            </div>
            <div className="ProdutDisplay-right">
                <h1>{product.name}</h1>
                <div className="ProdutDisplay-right-star" aria-label={product.reviewsCount
                    ? `${Number(product.averageRating).toFixed(1)} out of 5 from ${product.reviewsCount} reviews`
                    : 'No reviews yet'}>
                    {Array.from({ length: 5 }, (_, index) => (
                        <img
                            key={index}
                            src={index < Math.round(Number(product.averageRating) || 0) ? star_icon : star_dull_icon}
                            alt=""
                        />
                    ))}
                    <p>{product.reviewsCount
                        ? `${Number(product.averageRating).toFixed(1)} (${product.reviewsCount})`
                        : 'No reviews yet'}</p>
                </div>
                <div className="productdisplay_right-prices">
                    {Number(product.old_price) > Number(product.new_price) && (
                        <div className="productdisplay_right-price-old">PKR {product.old_price}</div>
                    )}
                    <div className="productdisplay_right-price-new">PKR {product.new_price}</div>
                    {getProductDiscountPercent(product.old_price, product.new_price) > 0 && (
                        <span className="productdisplay_discount-badge">
                            {getProductDiscountPercent(product.old_price, product.new_price)}% off
                        </span>
                    )}
                </div>
                <div className="productdisplay_right-description">
                    {product.description || 'Contact us for more information about this product.'}
                </div>

                {product.specifications?.length > 0 && (
                    <dl className="product-specifications">
                        {product.specifications.map((specification, index) => (
                            <div key={`${specification.name}-${index}`}>
                                <dt>{specification.name}</dt>
                                <dd>{specification.value}</dd>
                            </div>
                        ))}
                    </dl>
                )}

                {hasSelectableOptions && (
                    <div className="productdisplay_right-size">
                        <h2>{product.variants?.length ? 'Choose an option' : 'Select size'}</h2>
                        <div className="productdisplay_right-size-options">
                            {options.map((option) => (
                                <button
                                    type="button"
                                    key={option.label}
                                    className={`size-option ${selectedOption === option.label ? 'size-selected' : ''}`}
                                    onClick={() => setSelectedOption(option.label)}
                                    aria-pressed={selectedOption === option.label}
                                >
                                    {option.label}
                                </button>
                            ))}
                        </div>
                        {!options.length && (
                            <p className="size-warning">This product is currently out of stock.</p>
                        )}
                        {options.length > 1 && !selectedOption && (
                            <p className="size-warning">Choose an available option to continue.</p>
                        )}
                    </div>
                )}

                {inquiryOnly ? (
                    <a
                        className="add-to-cart-btn product-inquiry-btn"
                        href={`mailto:saifibr2004@gmail.com?subject=${encodeURIComponent(`Inquiry about ${product.name}`)}`}
                    >
                        Contact us about this item
                    </a>
                ) : (
                    <button
                        onClick={handleAddToCart}
                        disabled={addingToCart || !hasStock || (hasSelectableOptions && !selectedOption)}
                        className={`add-to-cart-btn ${addingToCart ? 'adding' : ''} ${!hasStock ? 'disabled' : ''}`}
                    >
                        {addingToCart ? (
                            <>
                                <span className="loading-spinner"></span>
                                Adding...
                            </>
                        ) : hasStock ? (
                            'ADD TO CART'
                        ) : (
                            'OUT OF STOCK'
                        )}
                    </button>
                )}

                <p className="producr-display-right-category">
                    <span>Category :</span> {product.category_name || product.category}
                    {product.subcategory && ` / ${product.subcategory_name || product.subcategory}`}
                </p>
            </div>
        </div>
    )
}

export default ProdutDisplay;