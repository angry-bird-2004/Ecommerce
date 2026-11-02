import React from 'react'
import './footer.css'
import footer_logo from '../Frontend_Assets/logo_big.png'
import instagrm_icon from '../Frontend_Assets/instagram_icon.png'
import whattsapp_icon from '../Frontend_Assets/whatsapp_icon.png'

const Footer = () => {
  const currentYear = new Date().getFullYear();

  return (
    <footer className="footer-modern">
      <div className="footer-container">
        
        {/* Brand & Identity Section */}
        <div className="footer-brand">
          <div className="footer-logo-wrapper">
            <img src={footer_logo} alt="Shopper Logo" className="footer-logo-img" />
            <span className="footer-logo-text">SHOPPER</span>
          </div>
          <p className="footer-tagline">Your ultimate destination for modern shopping and style.</p>
        </div>

        {/* Navigation & Quick Links */}
        <div className="footer-nav-group">
          <h4 className="footer-heading">Quick Links</h4>
          <ul className="footer-links">
            <li><a href="/shop">Shop Collection</a></li>
            <li><a href="#contact">Get in Touch</a></li>
          </ul>
        </div>

        {/* Contact & Socials */}
        <div className="footer-contact-group" id="contact">
          <h4 className="footer-heading">Connect With Us</h4>
          <div className="footer-contact-items">
            <a href="tel:+923094840711" className="contact-item">
              <span className="contact-label">Call / WhatsApp:</span> 0309 4840711
            </a>
            <a href="mailto:saifibr2004@gmail.com" className="contact-item">
              <span className="contact-label">Email:</span> saifibr2004@gmail.com
            </a>
          </div>
          
          <div className="footer-socials" aria-label="Social media">
            <a
              className="social-btn"
              href="https://www.instagram.com/angrybird._.2004"
              target="_blank"
              rel="noreferrer"
              aria-label="Instagram"
            >
              <img src={instagrm_icon} alt="" />
            </a>
            <a
              className="social-btn"
              href="https://wa.me/923094840711"
              target="_blank"
              rel="noreferrer"
              aria-label="WhatsApp"
            >
              <img src={whattsapp_icon} alt="" />
            </a>
          </div>
        </div>

      </div>

      {/* Copyright Divider & Bottom Bar */}
      <div className="footer-bottom">
        <div className="footer-divider"></div>
        <p className="footer-copyright">
          © {currentYear} <strong>SHOPPER</strong>. All Rights Reserved.
        </p>
      </div>
    </footer>
  )
}

export default Footer