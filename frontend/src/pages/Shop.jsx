import React, { useContext, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { FiArrowRight, FiArrowUpRight } from 'react-icons/fi';
import { ShopContext } from '../context/ShopContext';
import Item from '../Items/item';
import './Css/shopcategories.css';

const Shop = () => {
  const {
    all_product: products,
    productsLoading,
    categories,
    categoriesLoading,
    categoriesError,
    loadCategories,
  } = useContext(ShopContext);
  const navigate = useNavigate();
  const [selectedCategory, setSelectedCategory] = useState('');
  const [selectedSubcategory, setSelectedSubcategory] = useState('');
  const activeCategory = categories.find((category) => category.slug === selectedCategory);
  const visibleProducts = useMemo(
    () => products.filter((product) => product.available !== false),
    [products]
  );
  const featuredProducts = useMemo(() => visibleProducts.slice(0, 4), [visibleProducts]);
  const heroProduct = visibleProducts[0];
  const categoryCards = useMemo(() => categories.map((category) => {
    const categoryProducts = visibleProducts.filter((product) => product.category === category.slug);
    return {
      ...category,
      count: categoryProducts.length,
      image: categoryProducts[0]?.image,
    };
  }), [categories, visibleProducts]);

  const browseCategory = (categorySlug, subcategorySlug = '') => {
    const params = new URLSearchParams();
    if (categorySlug) params.set('category', categorySlug);
    if (subcategorySlug) params.set('subcategory', subcategorySlug);
    const query = params.toString();
    navigate(`/shop${query ? `?${query}` : ''}`);
  };

  const browseSelection = () => browseCategory(selectedCategory, selectedSubcategory);

  return (
    <main className="home-page">
      <section className="home-hero" aria-labelledby="home-hero-title">
        <div className="home-hero-copy">
          <p className="home-eyebrow">THE EVERYDAY EDIT</p>
          <h1 id="home-hero-title">Good finds.<br />Better everyday.</h1>
          <p className="home-hero-description">
            Thoughtful picks for your wardrobe, your home, and everything in between.
          </p>
          <div className="home-hero-actions">
            <Link to="/shop" className="home-primary-link">
              Explore the collection <FiArrowRight aria-hidden="true" />
            </Link>
            <a href="#home-categories" className="home-text-link">Browse categories</a>
          </div>
          <div className="home-hero-note">
            <span className="home-hero-note-mark" aria-hidden="true">✳</span>
            <span>Curated for real life, made to be yours.</span>
          </div>
        </div>
        <Link
          to={heroProduct ? `/product/${heroProduct.id}` : '/shop'}
          className="home-hero-visual"
          aria-label={heroProduct ? `Discover ${heroProduct.name}` : 'Explore the collection'}
        >
          {heroProduct?.image ? (
            <img src={heroProduct.image} alt={heroProduct.name} />
          ) : (
            <div className="home-hero-placeholder" aria-hidden="true">
              <span>SHOPPER</span>
            </div>
          )}
          <span className="home-hero-stamp">A LITTLE<br />SOMETHING<br />SPECIAL</span>
          {heroProduct && (
            <span className="home-hero-product">
              <span>Featured find</span>
              <strong>{heroProduct.name}</strong>
              <FiArrowUpRight aria-hidden="true" />
            </span>
          )}
        </Link>
      </section>

      <div className="home-benefits" aria-label="Shopping benefits">
        <span>Thoughtfully picked</span>
        <i aria-hidden="true" />
        <span>Easy, secure checkout</span>
        <i aria-hidden="true" />
        <span>Here to help, always</span>
      </div>

      <section className="home-categories" id="home-categories" aria-labelledby="home-categories-title">
        <div className="home-section-heading">
          <div>
            <p className="home-eyebrow">FIND YOUR NEXT FAVORITE</p>
            <h2 id="home-categories-title">Shop by category</h2>
          </div>
          {categories.length > 0 && (
            <Link to="/shop" className="home-view-all">View everything <FiArrowRight aria-hidden="true" /></Link>
          )}
        </div>
        {categoriesError && (
          <div className="home-categories-error" role="status">
            <span>{categoriesError}</span>
            <button type="button" onClick={loadCategories}>Retry</button>
          </div>
        )}
        {categoriesLoading ? (
          <p className="home-categories-message">Loading categories…</p>
        ) : categoryCards.length ? (
          <div className="home-category-grid">
            {categoryCards.map((category, index) => (
              <Link
                to={`/shop?${new URLSearchParams({ category: category.slug }).toString()}`}
                className={`home-category-card home-category-card-${index % 4}`}
                key={category.id || category.slug}
              >
                {category.image && <img src={category.image} alt="" loading="lazy" />}
                <span className="home-category-overlay" />
                <span className="home-category-info">
                  <span>{category.count ? `${category.count} ${category.count === 1 ? 'piece' : 'pieces'}` : 'Explore the edit'}</span>
                  <strong>{category.name}</strong>
                  <span className="home-category-arrow" aria-hidden="true"><FiArrowUpRight /></span>
                </span>
              </Link>
            ))}
          </div>
        ) : (
          !categoriesError && (
            <div className="home-category-empty">
              <p className="home-categories-message">New finds are on their way.</p>
              <Link to="/shop" className="home-primary-link">Browse all products <FiArrowRight aria-hidden="true" /></Link>
            </div>
          )
        )}
      </section>

      <section className="home-featured" aria-labelledby="home-featured-title">
        <div className="home-section-heading">
          <div>
            <p className="home-eyebrow">HANDPICKED FOR YOU</p>
            <h2 id="home-featured-title">A few good things</h2>
          </div>
          <Link to="/shop" className="home-view-all">Shop all <FiArrowRight aria-hidden="true" /></Link>
        </div>
        {productsLoading ? (
          <p className="home-categories-message">Finding the good stuff…</p>
        ) : featuredProducts.length ? (
          <div className="home-featured-grid">
            {featuredProducts.map((product) => (
              <Item
                key={product.id}
                id={product.id}
                name={product.name}
                image={product.image}
                new_price={product.new_price}
                old_price={product.old_price}
              />
            ))}
          </div>
        ) : (
          <div className="home-featured-empty">
            <span>Good things take time.</span>
            <p>Check back soon for fresh finds.</p>
          </div>
        )}
      </section>

      {!categoriesLoading && categories.length > 0 && (
        <section className="home-browse-panel" aria-label="Browse category">
          <div>
            <p className="home-eyebrow">LOOKING FOR SOMETHING SPECIFIC?</p>
            <h2>Start with a category.</h2>
          </div>
          <div className="home-category-picker">
            <label>
              <span>Category</span>
              <select
                value={selectedCategory}
                onChange={(event) => {
                  setSelectedCategory(event.target.value);
                  setSelectedSubcategory('');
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
            <button type="button" onClick={browseSelection} disabled={!selectedCategory}>
              Browse products <FiArrowRight aria-hidden="true" />
            </button>
          </div>
        </section>
      )}
    </main>
  );
};

export default Shop;
