import React, { useContext } from 'react'
import { useNavigate } from 'react-router-dom'
import Hero from '../Hero/Hero'
import Popular from '../popular/popular'
import Offers from '../components/Offers/offers'
import NewCottections from '../components/NewCollections/NewCottections'
import NewLetter from '../components/NewLetter/NewLetter'
import { ShopContext } from '../context/ShopContext'
import './Css/shopcategories.css'

const Shop = () => {
  const { categories, categoriesLoading, categoriesError, loadCategories } = useContext(ShopContext)
  const navigate = useNavigate()

  const browseCategory = (category, subcategory = '') => {
    const params = new URLSearchParams({ category: category.slug })
    if (subcategory) params.set('subcategory', subcategory.slug)
    navigate(`/shop?${params.toString()}`)
  }

  return (
    <div>
        <Hero/>
        <section className="home-categories" aria-labelledby="home-categories-title">
          <div className="home-categories-heading">
            <p>SHOP BY CATEGORY</p>
            <h2 id="home-categories-title">Explore our categories</h2>
          </div>
          {categoriesError && (
            <div className="home-categories-error" role="status">
              <span>{categoriesError}</span>
              <button type="button" onClick={loadCategories}>Retry</button>
            </div>
          )}
          {categoriesLoading ? (
            <p className="home-categories-message">Loading categories…</p>
          ) : categories.length ? (
            <div className="home-category-list">
              {categories.map((category) => (
                <article className="home-category-card" key={category.id}>
                  <button
                    type="button"
                    className="home-category-title"
                    onClick={() => browseCategory(category)}
                  >
                    {category.name}
                  </button>
                  {category.subcategories?.length ? (
                    <ul>
                      {category.subcategories.map((subcategory) => (
                        <li key={subcategory.id}>
                          <button
                            type="button"
                            onClick={() => browseCategory(category, subcategory)}
                          >
                            {subcategory.name}
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="home-category-empty">No subcategories yet</p>
                  )}
                </article>
              ))}
            </div>
          ) : (
            !categoriesError && <p className="home-categories-message">No categories have been added yet.</p>
          )}
        </section>
        <Popular/>
        <Offers/>
        <NewCottections/>
        <NewLetter/>
    </div>
  )
}

export default Shop