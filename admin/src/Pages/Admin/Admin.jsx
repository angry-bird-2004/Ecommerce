import React, { useEffect, useState } from 'react'
import './Admin.css'
import Sidebar from '../../Components/Sidebar/Sidebar'
import { Navigate, Route, Routes } from 'react-router-dom'
import AddProduct from '../../Components/AddProduct/AddProduct'
import ListProduct from '../../Components/ListProduct/ListProduct'
import Adminorder from '../../Components/Adminorder'
import CategoryManager from '../../Components/CategoryManager/CategoryManager'
import VendorManager from '../../Components/VendorManager/VendorManager'
import StoreSettings from '../../Components/StoreSettings/StoreSettings'
import AdminDashboard from '../../Components/AdminDashboard/AdminDashboard'
import { apiUrl } from '../../api'

const Admin = () => {
  const [token, setToken] = useState(() => localStorage.getItem('admin-token') || '')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    const expireSession = () => setToken('')
    window.addEventListener('admin-auth-expired', expireSession)
    return () => window.removeEventListener('admin-auth-expired', expireSession)
  }, [])

  const login = async (event) => {
    event.preventDefault()
    setSubmitting(true)
    setError('')
    try {
      const response = await fetch(apiUrl('/admin-login'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      })
      const data = await response.json()
      if (!response.ok || !data.success || !data.token) {
        throw new Error(data.message || 'Admin sign-in failed')
      }
      localStorage.setItem('admin-token', data.token)
      setToken(data.token)
      setPassword('')
    } catch (loginError) {
      setError(loginError.message || 'Could not connect to the server')
    } finally {
      setSubmitting(false)
    }
  }

  const logout = () => {
    localStorage.removeItem('admin-token')
    setToken('')
  }

  if (!token) {
    return (
      <main className="admin-login-container">
        <form className="admin-login" onSubmit={login}>
          <h1>Admin sign in</h1>
          <label htmlFor="admin-password">Admin password</label>
          <input
            id="admin-password"
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete="current-password"
            required
          />
          {error && <p className="admin-login-error" role="alert">{error}</p>}
          <button type="submit" disabled={submitting}>
            {submitting ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
      </main>
    )
  }

  return (
    <div className='admin'>
     <button className="admin-logout" type="button" onClick={logout}>Sign out</button>
     <Sidebar/>
     <Routes>
       <Route path='/' element={<Navigate to='/dashboard' replace />} />
       <Route path='/dashboard' element={<AdminDashboard/>}/>
       <Route path='/addproduct' element={<AddProduct/>}/>
       <Route path='/listproduct' element={<ListProduct/>}/>
       <Route path='/categories' element={<CategoryManager/>}/>
       <Route path='/vendors' element={<VendorManager/>}/>
       <Route path='/settings' element={<StoreSettings/>}/>
       <Route path='/adminorder' element={<Adminorder/>}/>
       <Route path='*' element={<Navigate to='/dashboard' replace />} />
     </Routes>
    </div>
  )
}

export default Admin