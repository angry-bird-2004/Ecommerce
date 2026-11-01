import React from 'react'
import './item.css'
import { Link } from "react-router-dom";


const Item = (props) => {
  return (
    <div className='item'>
     <Link to={`/product/${props.id}`} onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}>
       <img loading="lazy" decoding="async" src={props.image} alt={props.name} />
     </Link>
      <p>{props.name}</p>
      <div className="item-prices">
        <div className="item-price-new">
          PKR {props.new_price}
        </div>
        {Number(props.old_price) > Number(props.new_price) && (
          <div className="item-price-old">PKR {props.old_price}</div>
        )}
      </div>
    </div>
  )
}

export default Item
