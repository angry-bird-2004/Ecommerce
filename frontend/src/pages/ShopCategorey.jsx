import ProductCatalog from './ProductCatalog';

const ShopCategory = (props) => {
  return <ProductCatalog banner={props.banner} category={props.category} />;
};

export default ShopCategory;