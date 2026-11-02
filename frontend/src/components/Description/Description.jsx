import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiUrl } from '../../api';
import './Description.css';

const Description = ({ product }) => {
  const [activeTab, setActiveTab] = useState('description');
  const [reviews, setReviews] = useState([]);
  const [reviewsLoading, setReviewsLoading] = useState(true);
  const [reviewsError, setReviewsError] = useState('');
  const [rating, setRating] = useState('');
  const [comment, setComment] = useState('');
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    const token = localStorage.getItem('auth-token');
    setReviewsLoading(true);
    setReviewsError('');

    fetch(apiUrl(`/product-reviews?productId=${encodeURIComponent(product.id)}`), {
      headers: token ? { 'auth-token': token } : {},
    })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok || !data.success) {
          throw new Error(data.message || 'Could not load reviews');
        }
        return data;
      })
      .then((data) => {
        if (!active) return;
        setReviews(data.reviews || []);
        if (data.userReview) {
          setRating(String(data.userReview.rating));
          setComment(data.userReview.comment);
        } else {
          setRating('');
          setComment('');
        }
      })
      .catch((error) => {
        if (active) setReviewsError(error.message || 'Could not load reviews');
      })
      .finally(() => {
        if (active) setReviewsLoading(false);
      });

    return () => { active = false; };
  }, [product.id]);

  const submitReview = async (event) => {
    event.preventDefault();
    setSubmitError('');
    const token = localStorage.getItem('auth-token');
    if (!token) {
      setSubmitError('Sign in to write a review.');
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch(apiUrl('/product-reviews'), {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          'auth-token': token,
        },
        body: JSON.stringify({ productId: product.id, rating: Number(rating), comment }),
      });
      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.message || 'Could not submit your review');
      }
      setReviews(data.reviews || []);
      setRating(String(data.userReview?.rating || rating));
      setComment(data.userReview?.comment || comment);
    } catch (error) {
      setSubmitError(error.message || 'Could not submit your review');
    } finally {
      setSubmitting(false);
    }
  };

  const signedIn = Boolean(localStorage.getItem('auth-token'));

  return (
    <section className="Description" aria-label={`${product.name} details`}>
      <div className="description-navigator" role="tablist" aria-label="Product details">
        <button
          id="description-tab"
          type="button"
          role="tab"
          aria-selected={activeTab === 'description'}
          aria-controls="description-panel"
          className={`description-nav-box ${activeTab === 'description' ? '' : 'fade'}`}
          onClick={() => setActiveTab('description')}
        >
          Description
        </button>
        <button
          id="reviews-tab"
          type="button"
          role="tab"
          aria-selected={activeTab === 'reviews'}
          aria-controls="reviews-panel"
          className={`description-nav-box ${activeTab === 'reviews' ? '' : 'fade'}`}
          onClick={() => setActiveTab('reviews')}
        >
          Reviews ({reviews.length})
        </button>
      </div>

      {activeTab === 'description' ? (
        <div id="description-panel" className="description-content description-text-pane" role="tabpanel" aria-labelledby="description-tab">
          {product.description?.trim()
            ? <p>{product.description}</p>
            : <p className="description-empty">No description has been added for this product yet.</p>}
        </div>
      ) : (
        <div id="reviews-panel" className="description-content reviews-pane" role="tabpanel" aria-labelledby="reviews-tab">
          {reviewsLoading ? (
            <p role="status">Loading reviews…</p>
          ) : reviewsError ? (
            <p className="review-error" role="alert">{reviewsError}</p>
          ) : reviews.length ? (
            <div className="review-list">
              {reviews.map((review, index) => (
                <article className="review-item" key={`${review.createdAt}-${index}`}>
                  <div className="review-item-heading">
                    <strong>{review.customerName}</strong>
                    <span>{review.rating} / 5</span>
                    {review.createdAt && (
                      <time dateTime={review.createdAt}>
                        {new Date(review.createdAt).toLocaleDateString()}
                      </time>
                    )}
                  </div>
                  <p>{review.comment}</p>
                </article>
              ))}
            </div>
          ) : (
            <p className="reviews-empty">No reviews yet.</p>
          )}

          {signedIn ? (
            <form className="review-form" onSubmit={submitReview}>
              <h2>Write a review</h2>
              <label htmlFor="review-rating">Rating</label>
              <select
                id="review-rating"
                value={rating}
                onChange={(event) => setRating(event.target.value)}
                required
              >
                <option value="" disabled>Choose a rating</option>
                {[5, 4, 3, 2, 1].map((value) => (
                  <option value={value} key={value}>{value} {value === 1 ? 'star' : 'stars'}</option>
                ))}
              </select>
              <label htmlFor="review-comment">Your review</label>
              <textarea
                id="review-comment"
                value={comment}
                onChange={(event) => setComment(event.target.value)}
                minLength="5"
                maxLength="1000"
                rows="4"
                required
              />
              {submitError && <p className="review-error" role="alert">{submitError}</p>}
              <button type="submit" disabled={submitting}>
                {submitting ? 'Submitting…' : 'Submit review'}
              </button>
            </form>
          ) : (
            <p className="review-signin"><Link to="/login">Sign in</Link> to write a review.</p>
          )}
        </div>
      )}
    </section>
  );
};

export default Description;