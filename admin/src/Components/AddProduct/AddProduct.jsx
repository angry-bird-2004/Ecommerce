import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import './AddProduct.css';
import upload_area from '../../assets/upload_area.svg';
import { ToastContainer, toast } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import { adminFetch, apiUrl } from '../../api';

const MAX_IMAGE_SIZE = 4 * 1024 * 1024;
const MAX_IMAGES = 10;

const AddProduct = () => {
  const [productDetails, setProductDetails] = useState({
    name: '',
    category: '',
    subcategory: '',
    description: '',
    new_price: '',
    old_price: '',
    discountPercent: '',
    stock: '1',
  });
  const [categories, setCategories] = useState([]);
  const [categoryError, setCategoryError] = useState('');
  const [images, setImages] = useState([]);
  const [variants, setVariants] = useState([]);
  const [specifications, setSpecifications] = useState([]);
  const [previewUrls, setPreviewUrls] = useState([]);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    fetch(apiUrl('/categories'))
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok || !data.success || !Array.isArray(data.categories)) {
          throw new Error(data.message || 'Could not load categories');
        }
        return data.categories;
      })
      .then((loadedCategories) => {
        if (!active) return;
        setCategories(loadedCategories);
        setProductDetails((current) => ({
          ...current,
          category: current.category || loadedCategories[0]?.slug || '',
        }));
      })
      .catch((error) => {
        console.error('Error fetching categories:', error);
        if (active) setCategoryError(error.message || 'Could not load categories');
      });

    return () => { active = false; };
  }, []);

  useEffect(() => {
    const urls = images.map((image) => URL.createObjectURL(image));
    setPreviewUrls(urls);
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, [images]);

  const selectedCategory = categories.find((category) => category.slug === productDetails.category);

  const changeHandler = (event) => {
    const { name, value } = event.target;
    setProductDetails((current) => {
      if (name === 'discountPercent') {
        const regularPrice = Number(current.old_price);
        const percent = Number(value);
        return {
          ...current,
          discountPercent: value,
          ...(Number.isFinite(regularPrice) && regularPrice >= 0
            ? {
              new_price: value === ''
                ? regularPrice.toFixed(2)
                : Number.isFinite(percent) && percent >= 0 && percent <= 100
                  ? (regularPrice * (1 - percent / 100)).toFixed(2)
                  : current.new_price,
            }
            : {}),
        };
      }

      return {
        ...current,
        [name]: value,
        ...(name === 'old_price' && value === '' ? { discountPercent: '' } : {}),
        ...(name === 'old_price' && value !== '' && current.discountPercent !== '' &&
          Number.isFinite(Number(value)) && Number.isFinite(Number(current.discountPercent))
          ? {
            new_price: (Number(value) * (1 - Number(current.discountPercent) / 100)).toFixed(2),
          }
          : {}),
        ...(name === 'category' ? { subcategory: '' } : {}),
        ...(name === 'new_price' ? { discountPercent: '' } : {}),
      };
    });
  };

  const imageHandler = (event) => {
    const selectedFiles = Array.from(event.target.files || []);
    event.target.value = '';
    if (!selectedFiles.length) return;
    if (images.length + selectedFiles.length > MAX_IMAGES) {
      toast.error(`Choose no more than ${MAX_IMAGES} images`);
      return;
    }

    const invalidFile = selectedFiles.find((file) => !file.type.startsWith('image/'));
    if (invalidFile) {
      toast.error('Choose image files only');
      return;
    }
    if (selectedFiles.some((file) => file.size > MAX_IMAGE_SIZE)) {
      toast.error('Each image must be 4 MB or smaller');
      return;
    }
    setImages((current) => [...current, ...selectedFiles]);
  };

  const updateRows = (setter, index, field, value) => {
    setter((current) => current.map((row, rowIndex) =>
      rowIndex === index ? { ...row, [field]: value } : row
    ));
  };

  const addProduct = async (event) => {
    event.preventDefault();
    if (!images.length) {
      toast.error('Choose at least one product image');
      return;
    }

    const newPrice = Number(productDetails.new_price);
    const oldPrice = productDetails.old_price === '' ? newPrice : Number(productDetails.old_price);
    if (!Number.isFinite(newPrice) || !Number.isFinite(oldPrice) ||
        newPrice < 0 || oldPrice < 0 || newPrice > oldPrice) {
      toast.error('Enter valid prices; the price cannot exceed the compare-at price');
      return;
    }

    const stock = Number(productDetails.stock);
    if (!Number.isInteger(stock) || stock < 0) {
      toast.error('Stock must be a non-negative whole number');
      return;
    }
    if (variants.some((variant) => !variant.label.trim() ||
        !Number.isInteger(Number(variant.stock)) || Number(variant.stock) < 0)) {
      toast.error('Each option needs a label and non-negative whole-number stock');
      return;
    }
    const variantLabels = variants.map((variant) => variant.label.trim().toLowerCase());
    if (new Set(variantLabels).size !== variantLabels.length) {
      toast.error('Option labels must be unique');
      return;
    }
    if (specifications.some((specification) => !specification.name.trim() || !specification.value.trim())) {
      toast.error('Complete or remove each product specification');
      return;
    }

    setSubmitting(true);
    try {
      const imageUrls = [];
      for (const image of images) {
        const uploadForm = new FormData();
        uploadForm.append('product', image);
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
        imageUrls.push(uploadData.image_urls[0]);
      }

      const response = await adminFetch('/addproduct', {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          ...productDetails,
          new_price: newPrice,
          old_price: oldPrice,
          stock,
          variants: variants.map((variant) => ({
            label: variant.label.trim(),
            stock: Number(variant.stock),
          })),
          specifications: specifications.map(({ name, value }) => ({
            name: name.trim(),
            value: value.trim(),
          })),
          images: imageUrls,
        }),
      });
      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.message || 'Could not add product');
      }

      toast.success('Product added successfully');
      setProductDetails((current) => ({
        name: '',
        category: current.category,
        subcategory: '',
        description: '',
        new_price: '',
        old_price: '',
        discountPercent: '',
        stock: '1',
      }));
      setImages([]);
      setVariants([]);
      setSpecifications([]);
    } catch (error) {
      console.error('Error adding product:', error);
      toast.error(error.message || 'Could not connect to the server');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form className="add-product" onSubmit={addProduct}>
      <h1>Add a product</h1>
      <div className="addprodcut-itemfield">
        <p>Product name</p>
        <input
          value={productDetails.name}
          onChange={changeHandler}
          type="text"
          name="name"
          placeholder="Type here"
          maxLength="120"
          required
        />
      </div>

      <div className="addprodcut-itemfield">
        <p>Description</p>
        <textarea
          value={productDetails.description}
          onChange={changeHandler}
          name="description"
          rows="4"
          maxLength="4000"
          placeholder="Describe the product, its condition, features, or care details"
        />
      </div>

      <div className="addproduct-price">
        <div className="addprodcut-itemfield">
          <p>Sale price (PKR)</p>
          <input
            value={productDetails.new_price}
            onChange={changeHandler}
            type="number"
            min="0"
            step="0.01"
            name="new_price"
            placeholder="Type here"
            required
          />
        </div>
        <div className="addprodcut-itemfield">
          <p>Regular price (compare-at)</p>
          <input
            value={productDetails.old_price}
            onChange={changeHandler}
            type="number"
            min="0"
            step="0.01"
            name="old_price"
            placeholder="Optional; defaults to sale price"
          />
        </div>
        <div className="addprodcut-itemfield">
          <p>Product discount (%)</p>
          <input
            value={productDetails.discountPercent}
            onChange={changeHandler}
            type="number"
            min="0"
            max="100"
            step="0.01"
            name="discountPercent"
            placeholder="Optional"
            disabled={productDetails.old_price === ''}
          />
          <p className="addproduct-category-help">Enter a regular price first, or set a sale price directly.</p>
        </div>
      </div>

      <div className="addprodcut-itemfield">
        <p>Category</p>
        <select
          name="category"
          className="addproduct-selector"
          value={productDetails.category}
          onChange={changeHandler}
          required
        >
          <option value="" disabled>Select category</option>
          {categories.map((category) => (
            <option key={category.id} value={category.slug}>{category.name}</option>
          ))}
        </select>
        {categoryError && <p className="addproduct-error" role="alert">{categoryError}</p>}
        <p className="addproduct-category-help">
          Add categories such as Home Appliances, Cars, Phones &amp; Gadgets, or Birds &amp; Animals
          on the <Link to="/categories">Categories page</Link>.
        </p>
      </div>

      <div className="addprodcut-itemfield">
        <p>Subcategory (optional)</p>
        <select
          name="subcategory"
          className="addproduct-selector"
          value={productDetails.subcategory}
          onChange={changeHandler}
          disabled={!selectedCategory || !selectedCategory.subcategories?.length}
        >
          <option value="">
            {!selectedCategory
              ? 'Select a category first'
              : selectedCategory.subcategories?.length
                ? 'Select subcategory'
                : 'No subcategories yet'}
          </option>
          {selectedCategory?.subcategories?.map((subcategory) => (
            <option key={subcategory.id} value={subcategory.slug}>{subcategory.name}</option>
          ))}
        </select>
        {selectedCategory && !selectedCategory.subcategories?.length && (
          <p className="addproduct-category-help">
            Add subcategories on the <Link to="/categories">Categories page</Link>.
          </p>
        )}
      </div>

      <section className="addproduct-options">
        <div className="addproduct-section-heading">
          <div>
            <h2>Options and stock</h2>
            <p>Add choices such as size, color, or storage. Leave options empty for a single item type.</p>
          </div>
          <button
            type="button"
            className="addproduct-row-add"
            onClick={() => setVariants((current) => [...current, { label: '', stock: '1' }])}
          >
            Add option
          </button>
        </div>
        {variants.length ? (
          <div className="addproduct-dynamic-list">
            {variants.map((variant, index) => (
              <div className="addproduct-dynamic-row" key={`variant-${index}`}>
                <label>
                  Option label
                  <input
                    value={variant.label}
                    maxLength="80"
                    placeholder="e.g. 128 GB, Black, Size M"
                    onChange={(event) => updateRows(setVariants, index, 'label', event.target.value)}
                    required
                  />
                </label>
                <label>
                  Stock
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={variant.stock}
                    onChange={(event) => updateRows(setVariants, index, 'stock', event.target.value)}
                    required
                  />
                </label>
                <button
                  type="button"
                  className="addproduct-row-remove"
                  onClick={() => setVariants((current) => current.filter((_, rowIndex) => rowIndex !== index))}
                  aria-label={`Remove option ${index + 1}`}
                >
                  Remove
                </button>
              </div>
            ))}
          </div>
        ) : (
          <div className="addprodcut-itemfield addproduct-base-stock">
            <label htmlFor="product-stock">Available stock</label>
            <input
              id="product-stock"
              type="number"
              min="0"
              step="1"
              name="stock"
              value={productDetails.stock}
              onChange={changeHandler}
              required
            />
          </div>
        )}
      </section>

      <section className="addproduct-options">
        <div className="addproduct-section-heading">
          <div>
            <h2>Product specifications</h2>
            <p>Add details that fit this product, such as brand, model, condition, or breed.</p>
          </div>
          <button
            type="button"
            className="addproduct-row-add"
            onClick={() => setSpecifications((current) => [...current, { name: '', value: '' }])}
          >
            Add detail
          </button>
        </div>
        {specifications.length > 0 && (
          <div className="addproduct-dynamic-list">
            {specifications.map((specification, index) => (
              <div className="addproduct-dynamic-row" key={`specification-${index}`}>
                <label>
                  Detail
                  <input
                    value={specification.name}
                    maxLength="60"
                    placeholder="e.g. Brand"
                    onChange={(event) => updateRows(setSpecifications, index, 'name', event.target.value)}
                    required
                  />
                </label>
                <label>
                  Value
                  <input
                    value={specification.value}
                    maxLength="300"
                    placeholder="e.g. Example"
                    onChange={(event) => updateRows(setSpecifications, index, 'value', event.target.value)}
                    required
                  />
                </label>
                <button
                  type="button"
                  className="addproduct-row-remove"
                  onClick={() => setSpecifications((current) => current.filter((_, rowIndex) => rowIndex !== index))}
                  aria-label={`Remove detail ${index + 1}`}
                >
                  Remove
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      <div className="addprodcut-itemfield">
        <p>Product pictures (up to {MAX_IMAGES})</p>
        <div className="addproduct-image-picker">
          <label htmlFor="file-input" className="addproduct-upload-label">
            <img src={upload_area} alt="" className="addproduct-thumnail-img" />
            <span>Add pictures</span>
          </label>
          <input
            onChange={imageHandler}
            type="file"
            name="images"
            id="file-input"
            accept="image/*"
            multiple
            hidden
          />
          {images.map((image, index) => (
            <div className="addproduct-image-preview" key={`${image.name}-${image.lastModified}-${index}`}>
              <img src={previewUrls[index] || upload_area} alt={`Product preview ${index + 1}`} />
              <button
                type="button"
                onClick={() => setImages((current) => current.filter((_, imageIndex) => imageIndex !== index))}
                aria-label={`Remove picture ${index + 1}`}
              >
                Remove
              </button>
            </div>
          ))}
        </div>
      </div>

      <button type="submit" className="addproduct-btn" disabled={submitting || !categories.length}>
        {submitting ? 'Adding…' : 'Add product'}
      </button>
      <ToastContainer />
    </form>
  );
};

export default AddProduct;
