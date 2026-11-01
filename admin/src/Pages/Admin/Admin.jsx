import React from 'react'
import './Admin.css'
import Sidebar from '../../Components/Sidebar/Sidebar'
import { Navigate, Route, Routes } from 'react-router-dom'
import AddProduct from '../../Components/AddProduct/AddProduct'
import ListProduct from '../../Components/ListProduct/ListProduct'
import Adminorder from '../../Components/Adminorder'
import CategoryManager from '../../Components/CategoryManager/CategoryManager'
const Admin = () => {
  return (
    <div className='admin'>
     <Sidebar/>
     <Routes>
       <Route path='/' element={<Navigate to='/listproduct' replace />} />
       <Route path='/addproduct' element={<AddProduct/>}/>
       <Route path='/listproduct' element={<ListProduct/>}/>
       <Route path='/categories' element={<CategoryManager/>}/>
       <Route path='/adminorder' element={<Adminorder/>}/>
       <Route path='*' element={<Navigate to='/listproduct' replace />} />
     </Routes>
    </div>
  )
}

export default Admin