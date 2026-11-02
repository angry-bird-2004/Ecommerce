import React, { useContext } from 'react';
import { ShopContext } from '../context/ShopContext';
import { useParams } from 'react-router-dom';
import Breadcrums from '../components/Breadcrums/Breadcrums';
import ProdutDisplay from '../components/ProductDisplay/ProdutDisplay';
import Description from '../components/Description/Description';
import RelatedProduct from '../components/RelatedProduct/RelatedProduct';
import './Css/productcatalog.css';

const Product = () => {
  const { all_products, productsError, productsLoading, loadProducts } = useContext(ShopContext);
  const { productId } = useParams();
  const product = Array.isArray(all_products)
    ? all_products.find((item) => item.id === Number(productId))
    : null;

  if (productsLoading) {
    return <div className="catalog-message" role="status">Loading product…</div>;
  }

  if (!product) {
    return (
      <div style={{ padding: '2rem', textAlign: 'center' }}>
        <h2>Product not found</h2>
        {productsError && <p role="status">{productsError}</p>}
        <p>Please try another product or go back to the shop.</p>
        <button type="button" onClick={loadProducts}>Retry live catalog</button>
      </div>
    );
  }

  return (
    <div>
      {productsError && (
        <div className="catalog-message catalog-warning" role="status">
          <p>{productsError}</p>
          <button type="button" onClick={loadProducts}>Retry live catalog</button>
        </div>
      )}
      <Breadcrums product={product} />
      <ProdutDisplay product={product} />
      <Description product={product} />
      <RelatedProduct product={product} />
    </div>
  );
};

export default Product;
