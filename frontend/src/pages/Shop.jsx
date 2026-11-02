import React, { useContext, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ShopContext } from '../context/ShopContext'
import './Css/shopcategories.css'

const Shop = () => {
  const { categories, categoriesLoading, categoriesError, loadCategories } = useContext(ShopContext)
  const navigate = useNavigate()
  const [selectedCategory, setSelectedCategory] = useState('')
  const [selectedSubcategory, setSelectedSubcategory] = useState('')
  const activeCategory = categories.find((category) => category.slug === selectedCategory)

  const browseCategory = () => {
    if (!selectedCategory) return
    const params = new URLSearchParams({ category: selectedCategory })
    if (selectedSubcategory) params.set('subcategory', selectedSubcategory)
    navigate(`/shop?${params.toString()}`)
  }

  return (
    <div>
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
            <div className="home-category-picker">
              <label>
                <span>Category</span>
                <select
                  value={selectedCategory}
                  onChange={(event) => {
                    setSelectedCategory(event.target.value)
                    setSelectedSubcategory('')
                  }}
                >
                  <option value="">Choose a category</option>
                  {categories.map((category) => (
                    <option key={category.id} value={category.slug}>{category.name}</option>
                  ))}
                </select>
              </label>
              {activeCategory?.subcategories?.length > 0 && (
                <label>
                  <span>Subcategory</span>
                  <select value={selectedSubcategory} onChange={(event) => setSelectedSubcategory(event.target.value)}>
                    <option value="">All {activeCategory.name}</option>
                    {activeCategory.subcategories.map((subcategory) => (
                      <option key={subcategory.id} value={subcategory.slug}>{subcategory.name}</option>
                    ))}
                  </select>
                </label>
              )}
              <button type="button" onClick={browseCategory} disabled={!selectedCategory}>
                Browse products
              </button>
            </div>
          ) : (
            !categoriesError && <p className="home-categories-message">No categories have been added yet.</p>
          )}
        </section>
    </div>
  )
}

export default Shop