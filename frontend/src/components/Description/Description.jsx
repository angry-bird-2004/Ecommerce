import React, { useState } from 'react'
import './Description.css'

const Description = ({ product }) => {
  const [activeTab, setActiveTab] = useState('description');

  // Fallback description if none is passed, or dynamically use product.description
  const descriptionText = product?.description || 
    "Experience supreme comfort and modern style with this premium product, designed meticulously for everyday wear, exceptional durability, and effortless versatility.";
  
  const reviewsCount = product?.reviewsCount || 122;

  return (
    <div className='Description'>
        <div className="description-navigator">
            <div 
              className={`description-nav-box ${activeTab === 'description' ? '' : 'fade'}`}
              onClick={() => setActiveTab('description')}
              role="button"
              tabIndex={0}
            >
              Description
            </div>
            <div 
              className={`description-nav-box ${activeTab === 'reviews' ? '' : 'fade'}`}
              onClick={() => setActiveTab('reviews')}
              role="button"
              tabIndex={0}
            >
              Reviews ({reviewsCount})
            </div>
        </div>

        <div className="description-content">
            {activeTab === 'description' ? (
              <div className="description-text-pane">
                <p>{descriptionText}</p>
                {product?.subDescription && <p>{product.subDescription}</p>}
              </div>
            ) : (
              <div className="reviews-pane">
                <p className="reviews-placeholder">Customer reviews and ratings for this product will be displayed here.</p>
              </div>
            )}
        </div>
    </div>
  )
}

export default Description