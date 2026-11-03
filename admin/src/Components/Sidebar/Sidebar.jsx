import React from 'react'
import './Sidebar.css'
import { Link } from 'react-router-dom'
import add_product_icon from '../../assets/Product_Cart.svg'
import list_product_icon from '../../assets/Product_list_icon.svg'
import order_update_icon from '../../assets/order.png'
import { FiLayers, FiSettings } from 'react-icons/fi';
// import { FaClipboardList } from "react-icons/fa";

const Sidebar = () => {
  return (
    <div className='sidebar'>
    <Link to={'/addproduct'}  style={{textDecoration: 'none'}}>
      <div className="Sidebar-item">
        <img src={add_product_icon} alt="" />
        <p>Add Product</p>
      </div>
    </Link>
    <Link to={'/listproduct'}  style={{textDecoration: 'none'}}>
      <div className="Sidebar-item">
        <img src={list_product_icon} alt="" />
        <p>Product List</p>
      </div>
    </Link>
    <Link to={'/categories'} style={{ textDecoration: 'none' }}>
      <div className="Sidebar-item">
        <FiLayers aria-hidden="true" />
        <p>Categories</p>
      </div>
    </Link>
    <Link to={'/settings'} style={{ textDecoration: 'none' }}>
      <div className="Sidebar-item">
        <FiSettings aria-hidden="true" />
        <p>Shipping &amp; Discounts</p>
      </div>
    </Link>

      <Link to={'/adminorder'} style={{ textDecoration: 'none' }}>
        <div className="Sidebar-item">
          <img src={order_update_icon} alt="" />
          <p>Order Updates</p>
        </div>
      </Link>
    </div>
  )
}

export default Sidebar