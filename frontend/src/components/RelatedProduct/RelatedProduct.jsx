import React, { useContext } from 'react'
import './RelatedProduct.css'
import Item from '../../Items/item'
import { ShopContext } from '../../context/ShopContext'

const RelatedProduct = ({ product }) => {
  const { all_products } = useContext(ShopContext)
  const relatedProducts = all_products
    .filter((entry) => entry.id !== product.id && entry.category === product.category)
    .slice(0, 4)

  if (!relatedProducts.length) return null

  return (
    <div className='RelatedProduct'>
      <h1>Related Products</h1>
      <hr />
      <div className="relatedproduct-item">
        {relatedProducts.map((item) => {
          return (
            <Item
              key={item.id}
              id={item.id}
              name={item.name}
              image={item.image}
              modelUrl={item.modelUrl}
              new_price={item.new_price}
              old_price={item.old_price}
            />
          )
        })}
      </div>
    </div>
  )
}

export default RelatedProduct
