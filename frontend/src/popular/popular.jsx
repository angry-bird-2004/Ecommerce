import React, { useEffect, useState } from 'react'
import './popular.css'
import sampleProducts from '../components/Frontend_Assets/data'
import Item from '../Items/item' 
import { apiUrl } from '../api';

const Popular = () => {
  const[popularProducts,setPopularProducts] = useState(sampleProducts);

  useEffect(()=>{
    fetch(apiUrl('/popularinwomen'))
    .then((response) => {
      if (!response.ok) throw new Error(`Popular products request failed (${response.status})`);
      return response.json();
    })
    .then((data) => {
      if (Array.isArray(data) && data.length > 0) setPopularProducts(data);
    })
    .catch((error) => console.error('Error fetching popular products:', error));
  },[])
  return (
    <div className='popular'>
      <h1>POPULAR PRODUCTS</h1>
      <hr />
      <div className="popular-item">
        {popularProducts.map((item, i) => {
          return (
            <Item
              key={i}
              id={item.id}
              name={item.name}
              image={item.image}
              new_price={item.new_price}
              old_price={item.old_price}
            />
          )
        })}
      </div>
    </div>
  )
}

export default Popular
