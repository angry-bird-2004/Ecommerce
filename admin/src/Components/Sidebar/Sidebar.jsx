import React from 'react'
import './Sidebar.css'
import { NavLink } from 'react-router-dom'
import add_product_icon from '../../assets/Product_Cart.svg'
import list_product_icon from '../../assets/Product_list_icon.svg'
import order_update_icon from '../../assets/order.png'
import { FiHome, FiLayers, FiSettings, FiUsers } from 'react-icons/fi';
// import { FaClipboardList } from "react-icons/fa";

const Sidebar = () => {
  return (
    <div className='sidebar'>
    <NavLink to={'/dashboard'} style={{ textDecoration: 'none' }}>
      <div className="Sidebar-item">
        <FiHome aria-hidden="true" />
        <p>Overview</p>
      </div>
    </NavLink>
    <NavLink to={'/addproduct'}  style={{textDecoration: 'none'}}>
      <div className="Sidebar-item">
        <img src={add_product_icon} alt="" />
        <p>Add Product</p>
      </div>
    </NavLink>
    <NavLink to={'/listproduct'}  style={{textDecoration: 'none'}}>
      <div className="Sidebar-item">
        <img src={list_product_icon} alt="" />
        <p>Product List</p>
      </div>
    </NavLink>
    <NavLink to={'/categories'} style={{ textDecoration: 'none' }}>
      <div className="Sidebar-item">
        <FiLayers aria-hidden="true" />
        <p>Categories</p>
      </div>
    </NavLink>
    <NavLink to={'/vendors'} style={{ textDecoration: 'none' }}>
      <div className="Sidebar-item">
        <FiUsers aria-hidden="true" />
        <p>Vendors</p>
      </div>
    </NavLink>
    <NavLink to={'/settings'} style={{ textDecoration: 'none' }}>
      <div className="Sidebar-item">
        <FiSettings aria-hidden="true" />
        <p>Shipping &amp; Discounts</p>
      </div>
    </NavLink>

      <NavLink to={'/adminorder'} style={{ textDecoration: 'none' }}>
        <div className="Sidebar-item">
          <img src={order_update_icon} alt="" />
          <p>Order Updates</p>
        </div>
      </NavLink>
    </div>
  )
}

export default Sidebar