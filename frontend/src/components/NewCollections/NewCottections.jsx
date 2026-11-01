import React, { useEffect, useState } from 'react'
import './newcollections.css'
import Item from '../../Items/item'
import sampleProducts from '../Frontend_Assets/all_product'
import { apiUrl } from '../../api';

const NewCottections = () => {
  const[new_collections,setNew_collection]= useState(sampleProducts.slice(-8));
  useEffect(()=>{
   fetch(apiUrl('/newcollections'))
   .then((response) => {
    if (!response.ok) throw new Error(`New collections request failed (${response.status})`);
    return response.json();
   })
   .then((data) => {
    if (Array.isArray(data) && data.length > 0) setNew_collection(data);
   })
   .catch((error) => console.error('Error fetching new collections:', error));
  },[])
  return (
    <div className='new-collections'>
      <h1>NEW COLLECTIONS</h1>
      <hr/>
      <div className="collections">
        {new_collections.map((product, i) => {
          return (
            <Item
              key={i}
              id={product.id}
              name={product.name}
              image={product.image}
              new_price={product.new_price}
              old_price={product.old_price}
            />
          )
        })}
      </div>
    </div>
  )
}

export default NewCottections
