import React, { useEffect, useState } from 'react';
import './ListProduct.css';
import { ImCross } from 'react-icons/im';
import { FiEdit2 } from 'react-icons/fi';
import { adminFetch, apiUrl } from '../../api';

const readResponse = async (response) => {
  const data = await response.json();
  if (!response.ok || data.success === false) {
    throw new Error(data.message || `Request failed (${response.status})`);
  }
  return data;
};

const ListProduct = () => {
  const [allproducts, setAllProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [editingProduct, setEditingProduct] = useState(null);
  const [categories, setCategories] = useState([]);
  const [success, setSuccess] = useState('');

  const fetchInfo = async () => {
    setLoading(true);
    setError('');
    try {
      const response = await fetch(apiUrl('/allproducts'));
      const products = await readResponse(response);
      if (!Array.isArray(products)) {
        throw new Error('Products response was not a list');
      }
      setAllProducts(products);
    } catch (requestError) {
      console.error('Error fetching products:', requestError);
      setError(requestError.message || 'Could not load products');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchInfo();
    fetch(apiUrl('/categories'))
      .then(readResponse)
      .then((data) => {
        if (!Array.isArray(data.categories)) throw new Error('Categories response was not a list');
        setCategories(data.categories);
      })
      .catch((requestError) => {
        console.error('Error fetching categories:', requestError);
        setError(requestError.message || 'Could not load categories');
      });
  }, []);

  const removeProduct = async (id) => {
    if (!window.confirm('Remove this product?')) return;

    try {
      const response = await adminFetch('/removeproduct', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id }),
      });
      await readResponse(response);
      setAllProducts((products) => products.filter((product) => product.id !== id));
      setSuccess('Product removed');
    } catch (requestError) {
      console.error('Error removing product:', requestError);
      setError(requestError.message || 'Could not remove product');
    }
  };

  const updateProduct = async (event) => {
    event.preventDefault();
    if (!editingProduct) return;

    setSaving(true);
    setError('');
    setSuccess('');
    try {
      const response = await adminFetch(`/updateproduct/${editingProduct.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: editingProduct.name,
          image: editingProduct.image,
          images: editingProduct.images?.length ? editingProduct.images : [editingProduct.image],
          category: editingProduct.category,
          subcategory: editingProduct.subcategory || '',
          new_price: editingProduct.new_price,
          old_price: editingProduct.old_price,
          description: editingProduct.description || '',
          stock: Number(editingProduct.stock || 0),
          variants: (editingProduct.variants || []).map((variant) => ({
            label: variant.label,
            stock: Number(variant.stock),
          })),
          specifications: editingProduct.specifications || [],
        }),
      });
      const data = await readResponse(response);
      setAllProducts((products) =>
        products.map((product) => product.id === data.product.id ? data.product : product)
      );
      setEditingProduct(null);
      setSuccess('Product changes saved');
    } catch (requestError) {
      console.error('Error updating product:', requestError);
      setError(requestError.message || 'Could not update product');
    } finally {
      setSaving(false);
    }
  };

  const updateProductRow = (field, index, key, value) => {
    setEditingProduct((product) => ({
      ...product,
      [field]: (product[field] || []).map((row, rowIndex) =>
        rowIndex === index ? { ...row, [key]: value } : row
      ),
    }));
  };

  const addProductRow = (field, row) => {
    setEditingProduct((product) => ({ ...product, [field]: [...(product[field] || []), row] }));
  };

  const removeProductRow = (field, index) => {
    setEditingProduct((product) => ({
      ...product,
      [field]: (product[field] || []).filter((_, rowIndex) => rowIndex !== index),
    }));
  };

  const updateEditField = (event) => {
    const { name, value } = event.target;
    setEditingProduct((product) => ({
      ...product,
      [name]: value,
      ...(name === 'category' ? { subcategory: '' } : {}),
      ...(name === 'image' ? {
        images: [value, ...(product.images || []).slice(1)],
      } : {}),
    }));
  };

  const editCategory = categories.find((category) => category.slug === editingProduct?.category);
  const categoryName = (slug) => categories.find((category) => category.slug === slug)?.name || slug;
  const subcategoryName = (categorySlug, subcategorySlug) => {
    const category = categories.find((item) => item.slug === categorySlug);
    return category?.subcategories.find((item) => item.slug === subcategorySlug)?.name || subcategorySlug;
  };

  return (
    <div className="list-product">
      <h1>All Product List</h1>
      {error && <p className="listproduct-error" role="alert">{error}</p>}
      {success && <p className="listproduct-success" role="status">{success}</p>}
      <div className="listproduct-format-main">
        <p>Product</p>
        <p>Title</p>
        <p>Old price</p>
        <p>New price</p>
        <p>Category</p>
        <p>Actions</p>
      </div>
      <div className="listproduct-allproduct">
        <hr />
        {loading ? (
          <p className="listproduct-message">Loading products…</p>
        ) : allproducts.length === 0 ? (
          <p className="listproduct-message">No products yet. Add one to see it here.</p>
        ) : allproducts.map((product) => (
          <div key={product.id} className="listproduct-format-main listproduct-format">
            <img src={product.image} alt={product.name} className="listproduct-icon" />
            <p data-label="Product name">{product.name}</p>
            <p data-label="Regular price">PKR {product.old_price}</p>
            <p data-label="Sale price">PKR {product.new_price}</p>
            <p data-label="Category">
              {categoryName(product.category)}
              {product.subcategory && ` / ${subcategoryName(product.category, product.subcategory)}`}
            </p>
            <div className="listproduct-actions">
              <button
                type="button"
                className="listproduct-edit"
                onClick={() => {
                  setSuccess('');
                  setEditingProduct({
                    ...product,
                    variants: (product.variants || []).map((variant) => ({ ...variant })),
                    specifications: (product.specifications || []).map((specification) => ({ ...specification })),
                  });
                }}
                aria-label={`Edit ${product.name}`}
              >
                <FiEdit2 aria-hidden="true" />
                Edit
              </button>
              <button
                type="button"
                className="listproduct-remove"
                onClick={() => removeProduct(product.id)}
                aria-label={`Remove ${product.name}`}
              >
                <ImCross aria-hidden="true" />
              </button>
            </div>
          </div>
        ))}
      </div>

      {editingProduct && (
        <div className="listproduct-modal-backdrop" role="presentation">
          <form className="listproduct-edit-form" onSubmit={updateProduct} aria-label="Edit product">
            <h2>Edit product</h2>
            {error && <p className="listproduct-error" role="alert">{error}</p>}
            <label>
              Product name
              <input name="name" value={editingProduct.name} onChange={updateEditField} required maxLength="120" />
            </label>
            <label>
              Image URL
              <input name="image" value={editingProduct.image} onChange={updateEditField} required />
            </label>
            <label>
              Description
              <textarea
                name="description"
                value={editingProduct.description || ''}
                onChange={updateEditField}
                rows="4"
                maxLength="4000"
              />
            </label>
            <label>
              Category
              <select name="category" value={editingProduct.category} onChange={updateEditField} required>
                <option value="" disabled>Select category</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.slug}>{category.name}</option>
                ))}
              </select>
            </label>
            {editCategory?.subcategories?.length > 0 && (
              <label>
                Subcategory
                <select name="subcategory" value={editingProduct.subcategory || ''} onChange={updateEditField}>
                  <option value="">No subcategory</option>
                  {editCategory.subcategories.map((subcategory) => (
                    <option key={subcategory.id} value={subcategory.slug}>{subcategory.name}</option>
                  ))}
                </select>
              </label>
            )}
            <div className="listproduct-edit-prices">
              <label>
                Regular price
                <input name="old_price" type="number" min="0" step="0.01" value={editingProduct.old_price} onChange={updateEditField} required />
              </label>
              <label>
                Sale price
                <input name="new_price" type="number" min="0" step="0.01" value={editingProduct.new_price} onChange={updateEditField} required />
              </label>
            </div>
            <label>
              Base stock
              <input name="stock" type="number" min="0" step="1" value={editingProduct.stock ?? 0} onChange={updateEditField} required />
            </label>
            <section className="listproduct-edit-options" aria-labelledby="edit-variants-title">
              <div className="listproduct-edit-section-heading">
                <h3 id="edit-variants-title">Options and stock</h3>
                <button type="button" onClick={() => addProductRow('variants', { label: '', stock: 0 })}>Add option</button>
              </div>
              {(editingProduct.variants || []).map((variant, index) => (
                <div className="listproduct-edit-row" key={`variant-${index}`}>
                  <label>
                    Option label
                    <input value={variant.label} maxLength="80" onChange={(event) => updateProductRow('variants', index, 'label', event.target.value)} />
                  </label>
                  <label>
                    Stock
                    <input type="number" min="0" step="1" value={variant.stock} onChange={(event) => updateProductRow('variants', index, 'stock', Number(event.target.value))} />
                  </label>
                  <button type="button" className="listproduct-row-remove" onClick={() => removeProductRow('variants', index)} aria-label={`Remove option ${index + 1}`}>Remove</button>
                </div>
              ))}
            </section>
            <section className="listproduct-edit-options" aria-labelledby="edit-specifications-title">
              <div className="listproduct-edit-section-heading">
                <h3 id="edit-specifications-title">Specifications</h3>
                <button type="button" onClick={() => addProductRow('specifications', { name: '', value: '' })}>Add specification</button>
              </div>
              {(editingProduct.specifications || []).map((specification, index) => (
                <div className="listproduct-edit-row" key={`specification-${index}`}>
                  <label>
                    Name
                    <input value={specification.name} maxLength="60" onChange={(event) => updateProductRow('specifications', index, 'name', event.target.value)} />
                  </label>
                  <label>
                    Value
                    <input value={specification.value} maxLength="300" onChange={(event) => updateProductRow('specifications', index, 'value', event.target.value)} />
                  </label>
                  <button type="button" className="listproduct-row-remove" onClick={() => removeProductRow('specifications', index)} aria-label={`Remove specification ${index + 1}`}>Remove</button>
                </div>
              ))}
            </section>
            <div className="listproduct-edit-actions">
              <button type="button" onClick={() => setEditingProduct(null)} disabled={saving}>Cancel</button>
              <button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save changes'}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export default ListProduct;
