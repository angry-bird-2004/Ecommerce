import React from 'react'
import './newletter.css'
const NewLetter = () => {
  return (
    <div className='newletter'>
        <h1>Get Exclusive Ofeers On Your Email</h1>
        <p>Subscribe To Our NewLetter and Stay Updated</p>
        <div>
            <input type="email" placeholder='Enter Your Email' id="" />
            <button>Subscribe</button>
        </div>
    </div>
  )
}

export default NewLetter