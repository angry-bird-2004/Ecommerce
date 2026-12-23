import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import './AddProduct.css';
import upload_area from '../../assets/upload_area.svg';
import { ToastContainer, toast } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import { adminFetch, apiUrl } from '../../api';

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

const AddProduct = () => {
  const [searchParams] = useSearchParams();
  const [productDetails, setProductDetails] = useState({
    name: '',
    category: '',
    subcategory: '',
    vendorId: searchParams.get('vendor') || '',
    vendorCost: '',
    expiryDate: '',
    description: '',
    modelUrl: '',
    new_price: '',
    old_price: '',
    discountPercent: '',
    stock: '1',
  });
  const [categories, setCategories] = useState([]);
  const [vendors, setVendors] = useState([]);
  const [existingProducts, setExistingProducts] = useState([]);
  const [categoryError, setCategoryError] = useState('');
  const [vendorError, setVendorError] = useState('');
  const [suggestionError, setSuggestionError] = useState('');
  const [images, setImages] = useState([]);
  const [imageUrls, setImageUrls] = useState([]);
  const [modelFile, setModelFile] = useState(null);
  const [variants, setVariants] = useState([]);
  const [specifications, setSpecifications] = useState([]);
  const [previewUrls, setPreviewUrls] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [selectedProductId, setSelectedProductId] = useState('');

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
    let active = true;
    adminFetch('/admin/products')
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok || !data.success || !Array.isArray(data.products)) {
          throw new Error(data.message || 'Could not load product suggestions');
        }
        return data.products;
      })
      .then((products) => {
        if (active) setExistingProducts(products);
      })
      .catch((error) => {
        console.error('Error fetching product suggestions:', error);
        if (active) setSuggestionError(error.message || 'Could not load product suggestions');
      });

    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    adminFetch('/vendors')
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok || !data.success || !Array.isArray(data.vendors)) {
          throw new Error(data.message || 'Could not load vendors');
        }
        return data.vendors;
      })
      .then((loadedVendors) => {
        if (active) setVendors(loadedVendors);
      })
      .catch((error) => {
        console.error('Error fetching vendors:', error);
        if (active) setVendorError(error.message || 'Could not load vendors');
      });

    return () => { active = false; };
  }, []);

  useEffect(() => {
    const urls = images.map((image) => URL.createObjectURL(image));
    setPreviewUrls(urls);
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, [images]);

  const selectedCategory = categories.find((category) => category.slug === productDetails.category);
  const subcategoryOptions = flattenSubcategories(selectedCategory?.subcategories || []);
  const categoryMatches = existingProducts.filter((product) =>
    product.category === productDetails.category
  );
  const vendorMatches = existingProducts.filter((product) =>
    String(product.vendorId || '') === productDetails.vendorId
  );
  const exactMatches = productDetails.category && productDetails.vendorId
    ? categoryMatches.filter((product) => String(product.vendorId || '') === productDetails.vendorId)
    : [];
  const suggestedProducts = exactMatches.length
    ? exactMatches
    : productDetails.vendorId
      ? vendorMatches
      : productDetails.category
        ? categoryMatches
        : [];

  const applyProductSuggestion = (productId) => {
    const product = existingProducts.find((entry) => String(entry.id) === productId);
    if (!product) return;

    const regularPrice = Number(product.old_price);
    const salePrice = Number(product.new_price);
    setProductDetails((current) => ({
      ...current,
      name: product.name || '',
      description: product.description || '',
      modelUrl: product.modelUrl || '',
      category: product.category || current.category,
      subcategory: product.subcategory || '',
      vendorId: current.vendorId || String(product.vendorId || ''),
      vendorCost: product.vendorCost == null ? '' : String(product.vendorCost),
      expiryDate: product.expiryDate || '',
      new_price: product.new_price == null ? '' : String(product.new_price),
      old_price: product.old_price == null ? '' : String(product.old_price),
      discountPercent: regularPrice > salePrice && regularPrice > 0
        ? String(Math.round((regularPrice - salePrice) / regularPrice * 10000) / 100)
        : '',
      stock: String(product.stock ?? 1),
    }));
    setImageUrls((product.images?.length ? product.images : [product.image])
      .filter((image) => typeof image === 'string' && image.trim())
      .slice(0, MAX_IMAGES));
    setImages([]);
    setModelFile(null);
    setVariants((product.variants || []).map((variant) => ({
      label: variant.label,
      stock: String(variant.stock),
    })));
    setSpecifications((product.specifications || []).map((specification) => ({ ...specification })));
    setSelectedProductId(String(product.id));
    toast.info(`Product ID ${product.id} selected. Saving will update this product.`);
  };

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
    if (imageUrls.length + images.length + selectedFiles.length > MAX_IMAGES) {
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

  const modelHandler = (event) => {
    const selectedFile = event.target.files?.[0];
    event.target.value = '';
    if (!selectedFile) return;
    if (!selectedFile.name.toLowerCase().endsWith('.glb')) {
      toast.error('Choose a .glb file. Convert .gltf files to GLB first.');
      return;
    }
    if (selectedFile.size > MAX_MODEL_SIZE) {
      toast.error('The 3D model must be 4 MB or smaller');
      return;
    }
    setModelFile(selectedFile);
  };

  const updateRows = (setter, index, field, value) => {
    setter((current) => current.map((row, rowIndex) =>
      rowIndex === index ? { ...row, [field]: value } : row
    ));
  };

  const addProduct = async (event) => {
    event.preventDefault();
    if (!images.length && !imageUrls.length) {
      toast.error('Choose at least one product image');
      return;
    }

    const newPrice = Number(productDetails.new_price);
    const oldPrice = productDetails.old_price === '' ? newPrice : Number(productDetails.old_price);
    if (!Number.isFinite(newPrice) || !Number.isFinite(oldPrice) ||
        newPrice < 0 || oldPrice < 0 || newPrice > oldPrice) {
      toast.error('Enter valid prices; selling price cannot exceed market price');
      return;
    }

    const vendorCost = productDetails.vendorCost === '' ? null : Number(productDetails.vendorCost);
    if (vendorCost !== null && (!Number.isFinite(vendorCost) || vendorCost < 0)) {
      toast.error('Vendor cost must be a non-negative number');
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
      const uploadedImageUrls = [];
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
        uploadedImageUrls.push(uploadData.image_urls[0]);
      }
      const productImages = [...imageUrls, ...uploadedImageUrls];
      let modelUrl = productDetails.modelUrl.trim();
      if (modelFile) {
        const uploadForm = new FormData();
        uploadForm.append('model', modelFile);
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

      const isUpdating = Boolean(selectedProductId);
      const response = await adminFetch(
        isUpdating ? `/updateproduct/${selectedProductId}` : '/addproduct',
        {
          method: isUpdating ? 'PUT' : 'POST',
          headers: {
            Accept: 'application/json',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            ...productDetails,
            modelUrl,
            new_price: newPrice,
            old_price: oldPrice,
            vendorCost,
            stock,
            variants: variants.map((variant) => ({
              label: variant.label.trim(),
              stock: Number(variant.stock),
            })),
            specifications: specifications.map(({ name, value }) => ({
              name: name.trim(),
              value: value.trim(),
            })),
            images: productImages,
          }),
        }
      );
      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.message || `Could not ${isUpdating ? 'update' : 'add'} product`);
      }

      if (isUpdating && data.product) {
        const savedVendorId = String(data.product.vendorId || '');
        setExistingProducts((products) => products.map((product) =>
          String(product.id) === selectedProductId
            ? {
              ...product,
              ...data.product,
              vendorId: savedVendorId,
              vendor_name: vendors.find((vendor) => vendor.id === savedVendorId)?.name || '',
              category_name: categories.find((category) =>
                category.slug === data.product.category
              )?.name || data.product.category,
            }
            : product
        ));
      }

      toast.success(isUpdating ? 'Product updated successfully' : 'Product added successfully');
      setSelectedProductId('');
      setProductDetails((current) => ({
        name: '',
        category: current.category,
        subcategory: '',
        vendorId: '',
        vendorCost: '',
        expiryDate: '',
        description: '',
        modelUrl: '',
        new_price: '',
        old_price: '',
        discountPercent: '',
        stock: '1',
      }));
      setImages([]);
      setImageUrls([]);
      setModelFile(null);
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
      <h1>{selectedProductId ? `Update product ID ${selectedProductId}` : 'Add a product'}</h1>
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
          <p>Your selling price (PKR)</p>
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
          <p>Market price (PKR)</p>
          <input
            value={productDetails.old_price}
            onChange={changeHandler}
            type="number"
            min="0"
            step="0.01"
            name="old_price"
            placeholder="Optional; defaults to selling price"
          />
        </div>
        <div className="addprodcut-itemfield">
          <p>Vendor price / cost (PKR)</p>
          <input
            value={productDetails.vendorCost}
            onChange={changeHandler}
            type="number"
            min="0"
            step="0.01"
            name="vendorCost"
            placeholder="Optional"
          />
        </div>
        <div className="addprodcut-itemfield">
          <p>Discount from market price (%)</p>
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
          <p className="addproduct-category-help">Enter a market price first, or set a selling price directly.</p>
        </div>
      </div>

      <div className="addprodcut-itemfield">
        <label htmlFor="product-expiry">Expiry date (optional)</label>
        <input
          id="product-expiry"
          value={productDetails.expiryDate}
          onChange={changeHandler}
          type="date"
          name="expiryDate"
        />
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
          {subcategoryOptions.map((subcategory) => (
            <option key={subcategory.id} value={subcategory.path}>{subcategory.label}</option>
          ))}
        </select>
        {selectedCategory && !selectedCategory.subcategories?.length && (
          <p className="addproduct-category-help">
            Add subcategories on the <Link to="/categories">Categories page</Link>.
          </p>
        )}
      </div>

      <div className="addprodcut-itemfield">
        <p>Vendor (optional)</p>
        <select
          name="vendorId"
          className="addproduct-selector"
          value={productDetails.vendorId}
          onChange={changeHandler}
        >
          <option value="">No vendor assigned</option>
          {vendors.map((vendor) => (
            <option key={vendor.id} value={vendor.id}>{vendor.name}</option>
          ))}
        </select>
        {vendorError && <p className="addproduct-error" role="alert">{vendorError}</p>}
        <p className="addproduct-category-help">
          Add or update vendor details on the <Link to="/vendors">Vendors page</Link>.
        </p>
      </div>

      <div className="addprodcut-itemfield">
        <label htmlFor="product-suggestion">Select an existing product to update (optional)</label>
        <select
          id="product-suggestion"
          className="addproduct-selector"
          value=""
          onChange={(event) => applyProductSuggestion(event.target.value)}
          disabled={!suggestedProducts.length}
        >
          <option value="">
            {suggestedProducts.length ? 'Choose a product to update' : 'No saved matches for this category and vendor'}
          </option>
          {suggestedProducts.map((product) => (
            <option key={product.id} value={String(product.id)}>
              ID {product.id} — {product.name} — {product.vendor_name || 'Unassigned vendor'} — {product.category_name || product.category}
            </option>
          ))}
        </select>
        {suggestionError ? (
          <p className="addproduct-error" role="alert">{suggestionError}</p>
        ) : (
          <p className="addproduct-category-help">
            Selecting a saved product updates it. Leave this empty to create a new product; names may repeat and each product has its own ID.
          </p>
        )}
        {selectedProductId && (
          <p className="addproduct-category-help">
            Updating product ID {selectedProductId}.{' '}
            <button type="button" onClick={() => setSelectedProductId('')}>
              Create a separate product instead
            </button>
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
          {imageUrls.map((image, index) => (
            <div className="addproduct-image-preview" key={`saved-${image}-${index}`}>
              <img src={image} alt={`Copied product picture ${index + 1}`} />
              <button
                type="button"
                onClick={() => setImageUrls((current) => current.filter((_, imageIndex) => imageIndex !== index))}
                aria-label={`Remove copied picture ${index + 1}`}
              >
                Remove
              </button>
            </div>
          ))}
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

      <div className="addprodcut-itemfield">
        <label htmlFor="product-model-file">Interactive 3D model (optional)</label>
        <input
          id="product-model-file"
          type="file"
          accept=".glb,model/gltf-binary,application/octet-stream"
          onChange={modelHandler}
        />
        <p className="addproduct-category-help">Upload one GLB 2.0 file up to 4 MB. Convert .gltf files to .glb first.</p>
        {modelFile && <p className="addproduct-category-help">Selected: {modelFile.name}</p>}
        {!modelFile && productDetails.modelUrl && (
          <p className="addproduct-category-help">
            A 3D model is saved for this product.{' '}
            <button
              type="button"
              onClick={() => setProductDetails((current) => ({ ...current, modelUrl: '' }))}
            >
              Remove model
            </button>
          </p>
        )}
        {modelFile && (
          <button type="button" onClick={() => setModelFile(null)}>Remove selected model</button>
        )}
      </div>

      <button type="submit" className="addproduct-btn" disabled={submitting || !categories.length}>
        {submitting ? 'Saving…' : selectedProductId ? 'Update product' : 'Add product'}
      </button>
      <ToastContainer />
    </form>
  );
};

export default AddProduct;
