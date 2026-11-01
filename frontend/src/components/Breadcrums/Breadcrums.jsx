import React from 'react';
import './Breadcrums.css';
import arrow_breadcrums from '../Frontend_Assets/breadcrum_arrow.png';

const Breadcrums = ({ product }) => {
  if (!product) return null;

  return (
    <div className='Breadcrums'>
      HOME <img src={arrow_breadcrums} alt="" />
      SHOP <img src={arrow_breadcrums} alt="" />
      {product.category} <img src={arrow_breadcrums} alt="" /> {product.name}
    </div>
  );
};

export default Breadcrums;
