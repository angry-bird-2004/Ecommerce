import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import './ListProduct.css';
import { ImCross } from 'react-icons/im';
import { FiEdit2 } from 'react-icons/fi';
import { adminFetch, apiUrl } from '../../api';
import {
  EXPIRY_ALERT_DAYS,
  getProductStock,
  hasExpiryAlert,
  LOW_STOCK_THRESHOLD,
} from '../../utils/inventory';

const MAX_IMAGE_SIZE = 4 * 1024 * 1024;
const MAX_IMAGES = 10;
const MAX_MODEL_SIZE = 4 * 1024 * 1024;

const flattenSubcategories = (subcategories, parentLabel = '', parentPath = '') =>
  subcategories.flatMap((subcategory) => {
    const path = subcategory.path || [parentPath, subcategory.slug].filter(Boolean).join('/');
    const label = [parentLabel, subcategory.name].filter(Boolean).join(' / ');
    return [
      { ...subcategory, path, label },
      ...flattenSubcategories(subcategory.subcategories || [], label, path),
    ];
  });

const readResponse = async (response) => {
  const data = await response.json();
  if (!response.ok || data.success === false) {
    throw new Error(data.message || `Request failed (${response.status})`);
  }
  return data;
};

const ListProduct = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [allproducts, setAllProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [editingProduct, setEditingProduct] = useState(null);
  const [editImageFiles, setEditImageFiles] = useState([]);
  const [editImagePreviewUrls, setEditImagePreviewUrls] = useState([]);
  const [editModelFile, setEditModelFile] = useState(null);
  const [categories, setCategories] = useState([]);
  const [vendors, setVendors] = useState([]);
  const [searchText, setSearchText] = useState(() => searchParams.get('search') || '');
  const [categoryFilter, setCategoryFilter] = useState(() => searchParams.get('category') || '');
  const [vendorFilter, setVendorFilter] = useState(() => searchParams.get('vendor') || '');
  const [inventoryFilter, setInventoryFilter] = useState(() => searchParams.get('inventory') || '');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    const urls = editImageFiles.map((file) => URL.createObjectURL(file));
    setEditImagePreviewUrls(urls);
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, [editImageFiles]);

  const fetchInfo = async () => {
    setLoading(true);
    setError('');
    try {
      const response = await adminFetch('/admin/products');
      const data = await readResponse(response);
      if (!Array.isArray(data.products)) {
        throw new Error('Products response was not a list');
      }
      setAllProducts(data.products);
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
    adminFetch('/vendors')
      .then(readResponse)
      .then((data) => {
        if (!Array.isArray(data.vendors)) throw new Error('Vendors response was not a list');
        setVendors(data.vendors);
      })
      .catch((requestError) => {
        console.error('Error fetching vendors:', requestError);
        setError(requestError.message || 'Could not load vendors');
      });
  }, []);

  const removeProduct = async (id) => {
    if (!window.confirm('Remove this product?')) return;

    setSaving(true);
    setError('');
    setSuccess('');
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
    } finally {
      setSaving(false);
    }
  };

  const updateProduct = async (event) => {
    event.preventDefault();
    if (!editingProduct) return;

    const currentImages = (editingProduct.images || [])
      .filter((image) => typeof image === 'string' && image.trim());
    if (currentImages.length + editImageFiles.length > MAX_IMAGES) {
      setError(`Choose no more than ${MAX_IMAGES} images`);
      return;
    }
    if (!currentImages.length && !editImageFiles.length) {
      setError('Choose at least one product image');
      return;
    }

    setSaving(true);
    setError('');
    setSuccess('');
    try {
      const uploadedImageUrls = [];
      for (const imageFile of editImageFiles) {
        const uploadForm = new FormData();
        uploadForm.append('product', imageFile);
        const uploadResponse = await adminFetch('/upload', {
          method: 'POST',
          headers: { Accept: 'application/json' },
          body: uploadForm,
        });
        const uploadData = await uploadResponse.json();
        if (!uploadResponse.ok || !uploadData.success ||
            !Array.isArray(uploadData.image_urls) || uploadData.image_urls.length !== 1) {
          throw new Error(uploadData.message || 'Image upload failed');
        }
        uploadedImageUrls.push(uploadData.image_urls[0]);
      }

      let modelUrl = editingProduct.modelUrl || '';
      if (editModelFile) {
        const uploadForm = new FormData();
        uploadForm.append('model', editModelFile);
        const uploadResponse = await adminFetch('/upload-model', {
          method: 'POST',
          headers: { Accept: 'application/json' },
          body: uploadForm,
        });
        const uploadData = await uploadResponse.json();
        if (!uploadResponse.ok || !uploadData.success || typeof uploadData.model_url !== 'string') {
          throw new Error(uploadData.message || '3D model upload failed');
        }
        modelUrl = uploadData.model_url;
      }

      const images = [...currentImages, ...uploadedImageUrls];
      const response = await adminFetch(`/updateproduct/${editingProduct.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: editingProduct.name,
          image: images[0],
          images,
          modelUrl,
          category: editingProduct.category,
          subcategory: editingProduct.subcategory || '',
          vendorId: editingProduct.vendorId || '',
          vendorCost: editingProduct.vendorCost === '' ? null : Number(editingProduct.vendorCost),
          expiryDate: editingProduct.expiryDate || '',
          new_price: editingProduct.new_price,
          old_price: editingProduct.old_price,
          description: editingProduct.description || '',
          available: editingProduct.available !== false,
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
      setEditImageFiles([]);
      setEditModelFile(null);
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
    setEditingProduct((product) => {
      if (name === 'available') {
        return { ...product, available: value === 'true' };
      }

      if (name === 'discountPercent') {
        const regularPrice = Number(product.old_price);
        const percent = Number(value);
        return {
          ...product,
          discountPercent: value,
          ...(Number.isFinite(regularPrice) && regularPrice >= 0
            ? {
              new_price: value === ''
                ? regularPrice.toFixed(2)
                : Number.isFinite(percent) && percent >= 0 && percent <= 100
                  ? (regularPrice * (1 - percent / 100)).toFixed(2)
                  : product.new_price,
            }
            : {}),
        };
      }

      return {
        ...product,
        [name]: value,
        ...(name === 'old_price' && value === '' ? { discountPercent: '' } : {}),
        ...(name === 'old_price' && value !== '' && product.discountPercent !== '' &&
          Number.isFinite(Number(value)) && Number.isFinite(Number(product.discountPercent))
          ? {
            new_price: (Number(value) * (1 - Number(product.discountPercent) / 100)).toFixed(2),
          }
          : {}),
        ...(name === 'new_price' ? { discountPercent: '' } : {}),
        ...(name === 'category' ? { subcategory: '' } : {}),
        ...(name === 'image' ? {
          images: [value, ...(product.images || []).slice(1)],
        } : {}),
      };
    });
  };

  const editImageHandler = (event) => {
    const selectedFiles = Array.from(event.target.files || []);
    event.target.value = '';
    if (!selectedFiles.length) return;

    if ((editingProduct?.images?.length || 0) + editImageFiles.length + selectedFiles.length > MAX_IMAGES) {
      setError(`Choose no more than ${MAX_IMAGES} images`);
      return;
    }
    if (selectedFiles.some((file) => !file.type.startsWith('image/'))) {
      setError('Choose image files only');
      return;
    }
    if (selectedFiles.some((file) => file.size > MAX_IMAGE_SIZE)) {
      setError('Each image must be 4 MB or smaller');
      return;
    }

    setError('');
    setEditImageFiles((files) => [...files, ...selectedFiles]);
  };

  const editModelHandler = (event) => {
    const selectedFile = event.target.files?.[0];
    event.target.value = '';
    if (!selectedFile) return;
    if (!selectedFile.name.toLowerCase().endsWith('.glb')) {
      setError('Choose a .glb file. Convert .gltf files to GLB first.');
      return;
    }
    if (selectedFile.size > MAX_MODEL_SIZE) {
      setError('The 3D model must be 4 MB or smaller');
      return;
    }
    setError('');
    setEditModelFile(selectedFile);
  };

  const removeEditImage = (index) => {
    setEditingProduct((product) => {
      const images = (product.images || []).filter((_, imageIndex) => imageIndex !== index);
      return { ...product, images, image: images[0] || '' };
    });
  };

  const editCategory = categories.find((category) => category.slug === editingProduct?.category);
  const editSubcategoryOptions = flattenSubcategories(editCategory?.subcategories || []);
  const categoryName = (slug) => categories.find((category) => category.slug === slug)?.name || slug;
  const subcategoryName = (categorySlug, subcategorySlug) => {
    const category = categories.find((item) => item.slug === categorySlug);
    let children = category?.subcategories || [];
    const names = [];
    for (const slug of subcategorySlug.split('/')) {
      const match = children.find((item) => item.slug === slug);
      if (!match) return subcategorySlug;
      names.push(match.name);
      children = match.subcategories || [];
    }
    return names.join(' / ');
  };
  const vendorName = (vendorId) => vendors.find((vendor) => vendor.id === String(vendorId || ''))?.name || 'Unassigned';
  const searchQuery = searchText.trim().toLowerCase();
  const filteredProducts = allproducts.filter((product) => {
    const matchesSearch = product.name.toLowerCase().includes(searchQuery) ||
      String(product.id).includes(searchQuery);
    const matchesCategory = !categoryFilter || product.category === categoryFilter;
    const matchesVendor = !vendorFilter ||
      (vendorFilter === 'unassigned'
        ? !product.vendorId
        : String(product.vendorId || '') === vendorFilter);
    const stock = getProductStock(product);
    const matchesInventory = !inventoryFilter ||
      (inventoryFilter === 'active' && product.available !== false) ||
      (inventoryFilter === 'hidden' && product.available === false) ||
      (inventoryFilter === 'low-stock' && product.available !== false &&
        stock !== null && stock > 0 && stock <= LOW_STOCK_THRESHOLD) ||
      (inventoryFilter === 'out-of-stock' && product.available !== false && stock === 0) ||
      (inventoryFilter === 'expiring' && product.available !== false && hasExpiryAlert(product));
    return matchesSearch && matchesCategory && matchesVendor && matchesInventory;
  });

  return (
    <div className="list-product">
      <header className="listproduct-heading">
        <div>
          <h1>Products</h1>
          <p>Search, filter, and update your product catalog.</p>
        </div>
        <div className="listproduct-heading-actions">
          <span>{filteredProducts.length} of {allproducts.length} products</span>
          <button type="button" onClick={fetchInfo} disabled={loading}>
            {loading ? 'Refreshing…' : 'Refresh'}
          </button>
        </div>
      </header>
      {error && <p className="listproduct-error" role="alert">{error}</p>}
      {success && <p className="listproduct-success" role="status">{success}</p>}
      <div className="listproduct-filters">
        <label>
          Search products
          <input
            type="search"
            value={searchText}
            onChange={(event) => setSearchText(event.target.value)}
            placeholder="Search by product name or ID"
          />
        </label>
        <label>
          Category
          <select value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)}>
            <option value="">All categories</option>
            {categories.map((category) => (
              <option key={category.id} value={category.slug}>{category.name}</option>
            ))}
          </select>
        </label>
        <label>
          Vendor
          <select value={vendorFilter} onChange={(event) => setVendorFilter(event.target.value)}>
            <option value="">All vendors</option>
            <option value="unassigned">Unassigned</option>
            {vendors.map((vendor) => (
              <option key={vendor.id} value={vendor.id}>{vendor.name}</option>
            ))}
          </select>
        </label>
        <label>
          Inventory
          <select value={inventoryFilter} onChange={(event) => setInventoryFilter(event.target.value)}>
            <option value="">All inventory</option>
            <option value="active">Active products</option>
            <option value="low-stock">Low stock (1–{LOW_STOCK_THRESHOLD})</option>
            <option value="out-of-stock">Out of stock</option>
            <option value="expiring">Expired or expiring in {EXPIRY_ALERT_DAYS} days</option>
            <option value="hidden">Hidden from store</option>
          </select>
        </label>
        {(searchText || categoryFilter || vendorFilter || inventoryFilter) && (
          <button
            type="button"
            className="listproduct-clear-filters"
            onClick={() => {
              setSearchText('');
              setCategoryFilter('');
              setVendorFilter('');
              setInventoryFilter('');
              setSearchParams({});
            }}
          >
            Clear filters
          </button>
        )}
      </div>
      <div className="listproduct-format-main">
        <p>Product</p>
        <p>Title</p>
        <p>Vendor price</p>
        <p>Market price</p>
        <p>Selling price</p>
        <p>Category</p>
        <p>Vendor</p>
        <p>Expiry</p>
        <p>Actions</p>
      </div>
      <div className="listproduct-allproduct">
        <hr />
        {loading ? (
          <p className="listproduct-message">Loading products…</p>
        ) : allproducts.length === 0 ? (
          <p className="listproduct-message">No products yet. Add one to see it here.</p>
        ) : filteredProducts.length === 0 ? (
          <p className="listproduct-message">No products match these filters. Try changing or clearing them.</p>
        ) : filteredProducts.map((product) => (
          <div key={product.id} className="listproduct-format-main listproduct-format">
            <img src={product.image} alt={product.name} className="listproduct-icon" />
            <p data-label="Product name">
              {product.name}
              <span className="listproduct-id">ID: {product.id}</span>
              <span className={`listproduct-availability ${product.available === false ? 'hidden' : getProductStock(product) === null ? '' : getProductStock(product) === 0 ? 'out-of-stock' : getProductStock(product) <= LOW_STOCK_THRESHOLD ? 'low-stock' : ''}`}>
                {product.available === false
                  ? 'Hidden from store'
                  : getProductStock(product) === null
                    ? 'Stock not tracked'
                    : getProductStock(product) === 0
                    ? 'Out of stock'
                    : getProductStock(product) <= LOW_STOCK_THRESHOLD
                      ? 'Low stock'
                      : 'Active'}
              </span>
              <span className="listproduct-id">
                Stock: {getProductStock(product) === null ? 'not tracked' : getProductStock(product)}
                {product.variants?.length ? ` across ${product.variants.length} options` : ''}
              </span>
            </p>
            <p data-label="Vendor price">{product.vendorCost == null ? '—' : `PKR ${product.vendorCost}`}</p>
            <p data-label="Market price">PKR {product.old_price}</p>
            <p data-label="Selling price">
              PKR {product.new_price}
              {product.vendorCost != null && (
                <span className="listproduct-profit">
                  Gross profit: PKR {(Number(product.new_price) - Number(product.vendorCost)).toFixed(2)}
                </span>
              )}
            </p>
            <p data-label="Category">
              {categoryName(product.category)}
              {product.subcategory && ` / ${subcategoryName(product.category, product.subcategory)}`}
            </p>
            <p data-label="Vendor">{vendorName(product.vendorId)}</p>
            <p data-label="Expiry">{product.expiryDate || '—'}</p>
            <div className="listproduct-actions">
              <button
                type="button"
                className="listproduct-edit"
                disabled={saving}
                onClick={() => {
                  setSuccess('');
                  setEditImageFiles([]);
                  setEditModelFile(null);
                  const regularPrice = Number(product.old_price);
                  const salePrice = Number(product.new_price);
                  setEditingProduct({
                    ...product,
                    images: product.images?.length ? [...product.images] : [product.image].filter(Boolean),
                    discountPercent: regularPrice > salePrice && regularPrice > 0
                      ? String(Math.round((regularPrice - salePrice) / regularPrice * 10000) / 100)
                      : '',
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
                disabled={saving}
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
              Primary image URL
              <input
                name="image"
                value={editingProduct.image || ''}
                onChange={updateEditField}
                required={!editImageFiles.length && !editingProduct.images.length}
              />
            </label>
            <section className="listproduct-edit-options" aria-labelledby="edit-images-title">
              <div className="listproduct-edit-section-heading">
                <h3 id="edit-images-title">Product pictures (up to {MAX_IMAGES})</h3>
                <label className="listproduct-image-upload">
                  Add pictures
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={editImageHandler}
                    disabled={editingProduct.images.length + editImageFiles.length >= MAX_IMAGES}
                  />
                </label>
              </div>
              <p className="listproduct-edit-help">Image files must be 4 MB or smaller.</p>
              <div className="listproduct-edit-images">
                {editingProduct.images.map((image, index) => (
                  <div className="listproduct-edit-image" key={`${image}-${index}`}>
                    <img src={image} alt={`Product picture ${index + 1}`} />
                    <button
                      type="button"
                      className="listproduct-row-remove"
                      onClick={() => removeEditImage(index)}
                      aria-label={`Remove product picture ${index + 1}`}
                    >
                      Remove
                    </button>
                  </div>
                ))}
                {editImageFiles.map((file, index) => (
                  <div className="listproduct-edit-image" key={`${file.name}-${file.lastModified}-${index}`}>
                    <img src={editImagePreviewUrls[index] || undefined} alt={`New product picture ${index + 1}`} />
                    <button
                      type="button"
                      className="listproduct-row-remove"
                      onClick={() => setEditImageFiles((files) => files.filter((_, fileIndex) => fileIndex !== index))}
                      aria-label={`Remove new product picture ${index + 1}`}
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            </section>
            <section className="listproduct-edit-options" aria-labelledby="edit-model-title">
              <div className="listproduct-edit-section-heading">
                <h3 id="edit-model-title">Interactive 3D model</h3>
                <label className="listproduct-image-upload">
                  {editModelFile ? 'Replace selected model' : 'Upload GLB model'}
                  <input
                    type="file"
                    accept=".glb,model/gltf-binary,application/octet-stream"
                    onChange={editModelHandler}
                  />
                </label>
              </div>
              <p className="listproduct-edit-help">One GLB 2.0 file, up to 4 MB. Convert .gltf files to GLB first.</p>
              {editModelFile && <p className="listproduct-edit-help">Selected: {editModelFile.name}</p>}
              {!editModelFile && editingProduct.modelUrl && (
                <a href={editingProduct.modelUrl} target="_blank" rel="noreferrer">View current model file</a>
              )}
              {(editModelFile || editingProduct.modelUrl) && (
                <button
                  type="button"
                  className="listproduct-row-remove"
                  onClick={() => {
                    setEditModelFile(null);
                    setEditingProduct((product) => ({ ...product, modelUrl: '' }));
                  }}
                >
                  Remove 3D model
                </button>
              )}
            </section>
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
            <label>
              Vendor
              <select name="vendorId" value={editingProduct.vendorId || ''} onChange={updateEditField}>
                <option value="">No vendor assigned</option>
                {vendors.map((vendor) => (
                  <option key={vendor.id} value={vendor.id}>{vendor.name}</option>
                ))}
              </select>
            </label>
            <label>
              Store visibility
              <select
                name="available"
                value={editingProduct.available === false ? 'false' : 'true'}
                onChange={updateEditField}
              >
                <option value="true">Visible in store</option>
                <option value="false">Hidden from store</option>
              </select>
              <span className="listproduct-edit-help">
                Hidden products stay in admin and cannot be purchased.
              </span>
            </label>
            {editSubcategoryOptions.length > 0 && (
              <label>
                Subcategory
                <select name="subcategory" value={editingProduct.subcategory || ''} onChange={updateEditField}>
                  <option value="">No subcategory</option>
                  {editSubcategoryOptions.map((subcategory) => (
                    <option key={subcategory.id} value={subcategory.path}>{subcategory.label}</option>
                  ))}
                </select>
              </label>
            )}
            <div className="listproduct-edit-prices">
              <label>
                Market price
                <input name="old_price" type="number" min="0" step="0.01" value={editingProduct.old_price} onChange={updateEditField} required />
              </label>
              <label>
                Your selling price
                <input name="new_price" type="number" min="0" step="0.01" value={editingProduct.new_price} onChange={updateEditField} required />
              </label>
            </div>
            <label>
              Vendor price / cost
              <input
                name="vendorCost"
                type="number"
                min="0"
                step="0.01"
                value={editingProduct.vendorCost ?? ''}
                onChange={updateEditField}
              />
            </label>
            <label>
              Expiry date (optional)
              <input
                name="expiryDate"
                type="date"
                value={editingProduct.expiryDate || ''}
                onChange={updateEditField}
              />
            </label>
            <label>
              Discount from market price (%)
              <input
                name="discountPercent"
                type="number"
                min="0"
                max="100"
                step="0.01"
                value={editingProduct.discountPercent ?? ''}
                onChange={updateEditField}
                disabled={!editingProduct.old_price}
              />
              <span className="listproduct-edit-help">
                Enter a market price first, or set a selling price directly.
              </span>
            </label>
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
              <button
                type="button"
                onClick={() => {
                  setEditingProduct(null);
                  setEditImageFiles([]);
                  setEditModelFile(null);
                }}
                disabled={saving}
              >
                Cancel
              </button>
              <button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save changes'}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export default ListProduct;
