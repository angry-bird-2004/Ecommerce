import React, { useContext, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { FiArrowRight, FiArrowUpRight, FiHeart, FiLock, FiMessageCircle } from 'react-icons/fi';
import { ShopContext } from '../context/ShopContext';
import Item from '../Items/item';
import './Css/shopcategories.css';

const Shop = () => {
  const {
    all_products: products,
    productsLoading,
    categories,
    categoriesLoading,
    categoriesError,
    loadCategories,
  } = useContext(ShopContext);
  const navigate = useNavigate();
  const uniqueCategories = useMemo(
    () => [...new Map(categories.map((category) => [category.slug, category])).values()],
    [categories]
  );
  const visibleProducts = useMemo(
    () => products.filter((product) => product.available !== false),
    [products]
  );
  const featuredProducts = useMemo(() => visibleProducts.slice(0, 4), [visibleProducts]);
  const heroProduct = visibleProducts[0];
  const categoryCards = useMemo(() => {
    const categoryProducts = new Map();
    visibleProducts.forEach((product) => {
      if (!product.category) return;
      const current = categoryProducts.get(product.category);
      categoryProducts.set(product.category, {
        count: (current?.count || 0) + 1,
        image: current?.image || product.image,
      });
    });

    return uniqueCategories
      .map((category) => ({
        ...category,
        count: categoryProducts.get(category.slug)?.count || 0,
        image: categoryProducts.get(category.slug)?.image,
      }))
      .filter((category) => productsLoading || category.count > 0);
  }, [productsLoading, uniqueCategories, visibleProducts]);

  return (
    <main className="home-page">
      <section className="home-hero" aria-labelledby="home-hero-title">
        <div className="home-hero-copy">
          <p className="home-eyebrow">MATRIX / THE CONSIDERED EDIT</p>
          <h1 id="home-hero-title">Find your next<br /><span className="home-hero-title-accent">favorite thing.</span></h1>
          <p className="home-hero-description">
            A thoughtful mix of pieces for your style, your space, and the everyday in between.
          </p>
          <div className="home-hero-actions">
            <Link to="/shop" className="home-primary-link">
              Discover the collection <FiArrowRight aria-hidden="true" />
            </Link>
            <a href="#home-categories" className="home-text-link">Explore the edits</a>
          </div>
          <div className="home-hero-note">
            <span className="home-hero-note-mark" aria-hidden="true">✳</span>
            <span>Good design. A little more personality.</span>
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
              <span>Matrix</span>
            </div>
          )}
          <span className="home-hero-stamp">A LITTLE<br />MORE<br />YOU</span>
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
        <span><FiHeart aria-hidden="true" /> Thoughtfully picked</span>
        <i aria-hidden="true" />
        <span><FiLock aria-hidden="true" /> Secure checkout</span>
        <i aria-hidden="true" />
        <span><FiMessageCircle aria-hidden="true" /> Here to help, always</span>
      </div>

      <section className="home-categories" id="home-categories" aria-labelledby="home-categories-title">
        <div className="home-section-heading">
          <div>
            <p className="home-eyebrow">FIND YOUR NEXT FAVORITE</p>
            <h2 id="home-categories-title">Shop by category</h2>
          </div>
          {categoryCards.length > 0 && (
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
                modelUrl={product.modelUrl}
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

    </main>
  );
};

export default Shop;
