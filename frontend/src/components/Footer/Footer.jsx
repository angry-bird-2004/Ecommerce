import React from 'react'
import './footer.css'
import footer_logo from '../Frontend_Assets/logo_big.png'
import instagrm_icon from '../Frontend_Assets/instagram_icon.png'
import whattsapp_icon from '../Frontend_Assets/whatsapp_icon.png'

const Footer = () => {
  return (
    <footer className='footer'>
        <div className="footer-logo">
            <img src={footer_logo} alt="" />
            <p>SHOPPER</p>
        </div>
        <ul className="footer-links">
            <li><a href="/shop">Shop</a></li>
            <li><a href="#contact">Contact</a></li>
        </ul>
        <section className="footer-contact" id="contact" aria-labelledby="footer-contact-title">
            <h2 id="footer-contact-title">Contact us</h2>
            <div className="footer-contact-details">
                <a href="tel:+923094840711">Call or WhatsApp: 03094840711</a>
                <a href="mailto:saifibr2004@gmail.com">saifibr2004@gmail.com</a>
            </div>
            <div className="footer-social-icon" aria-label="Social media">
                <a
                    className="footer-icons-container"
                    href="https://www.instagram.com/angrybird._.2004"
                    target="_blank"
                    rel="noreferrer"
                    aria-label="Visit our Instagram"
                >
                    <img src={instagrm_icon} alt="" />
                </a>
                <a
                    className="footer-icons-container"
                    href="https://wa.me/923094840711"
                    target="_blank"
                    rel="noreferrer"
                    aria-label="Chat with us on WhatsApp"
                >
                    <img src={whattsapp_icon} alt="" />
                </a>
            </div>
        </section>
        <div className="footer-copy-right">
            <hr />
            <p>Copyright © {new Date().getFullYear()} - All Rights Reserved.</p>
        </div>
    </footer>
  )
}

export default Footer