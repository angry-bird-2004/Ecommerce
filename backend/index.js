const path = require('path');
const crypto = require('crypto');
require('dotenv').config({ path: path.join(__dirname, '.env') });

const port = process.env.PORT || 4000;
const express = require('express');
const app = express();
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { OAuth2Client } = require('google-auth-library');
const multer = require('multer');
const nodemailer = require('nodemailer');
const cors = require('cors');
const {
  decreaseCartItem,
  removeCartItem,
  removePurchasedCartItems,
} = require('./cart-utils');
const { buildOrderSnapshot } = require('./order-utils');
const {
  reserveOrderInventory,
  releaseOrderInventory,
} = require('./order-inventory');
const {
  DEFAULT_STORE_SETTINGS,
  calculateOrderPricing,
  normalizeStoreSettings,
} = require('./pricing-utils');
const {
  encodeCartKey,
  findSubcategoryByPath,
  isValidProductExpiryDate,
  normalizeProductOptions,
  normalizeProductVendorCost,
  parseCartKey,
} = require('./catalog-utils');
const { rewriteLegacyImageUrls } = require('./image-utils');
const { isValidGlbBuffer, isValidProductModelUrl } = require('./product-model');
const { sendNewOrderWhatsAppNotification } = require('./order-whatsapp-notification');

const JWT_SECRET = process.env.JWT_SECRET;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;
if (!JWT_SECRET || JWT_SECRET.length < 32) {
  throw new Error('JWT_SECRET must be set to a random secret of at least 32 characters.');
}
const FRONTEND_URL = process.env.FRONTEND_URL || (
  process.env.NODE_ENV === 'production'
    ? 'https://ecomfrontend-rho.vercel.app'
    : 'http://localhost:3000'
);
const ADMIN_URL = process.env.ADMIN_URL || (
  process.env.NODE_ENV === 'production'
    ? 'https://ecomadmin-one.vercel.app'
    : 'http://localhost:5173'
);
const MONGODB_URI = process.env.MONGO_URI || process.env.MONGODB_URI;
const MONGODB_NAME = process.env.MONGO_DB_NAME || 'ecommerce';
const API_PUBLIC_URL = (process.env.API_PUBLIC_URL || 'https://ecombackend-ochre-rho.vercel.app')
  .replace(/\/+$/, '')
  .replace(/\/api$/i, '');
const API_PUBLIC_BASE_URL = `${API_PUBLIC_URL}/api`;
if (!MONGODB_URI) {
  throw new Error('Missing MongoDB connection string. Set MONGO_URI in backend/.env.');
}

let databaseConnectionPromise;
const connectToDatabase = () => {
  if (databaseConnectionPromise) {
    return databaseConnectionPromise;
  }
  if (mongoose.connection.readyState === 1) {
    return Promise.resolve();
  }

  databaseConnectionPromise = mongoose
    .connect(MONGODB_URI, { dbName: MONGODB_NAME, serverSelectionTimeoutMS: 10000 })
    .then(async () => {
      const collections = await mongoose.connection.db
        .listCollections({ name: Product.collection.name }, { nameOnly: true })
        .toArray();
      if (collections.length) {
        const indexes = await Product.collection.indexes();
        if (indexes.some((index) => index.name === 'unique_product_name_category_vendor')) {
          await Product.collection.dropIndex('unique_product_name_category_vendor');
        }
      }
      console.log(`MongoDB connected successfully to ${mongoose.connection.name}`);
    })
    .finally(() => {
      databaseConnectionPromise = null;
    });

  return databaseConnectionPromise;
};

const fetchAdmin = (req, res, next) => {
  const token = req.header('auth-token');
  if (!token) {
    return res.status(401).json({ success: false, message: 'Admin authentication is required.' });
  }

  try {
    const data = jwt.verify(token, JWT_SECRET);
    if (data.admin !== true) {
      return res.status(403).json({ success: false, message: 'Admin access is required.' });
    }
    next();
  } catch {
    res.status(401).json({ success: false, message: 'Admin authentication is required.' });
  }
};

const allowedOrigins = new Set([
  ...[FRONTEND_URL, ADMIN_URL]
    .filter(Boolean)
    .flatMap((origins) => origins.split(',').map((origin) => new URL(origin.trim()).origin)),
  'https://ecomfrontend-rho.vercel.app',
  'https://ecomadmin-one.vercel.app',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
]);

app.use((req, res, next) => {
  if (req.url === '/api') {
    req.url = '/';
  } else if (req.url.startsWith('/api/')) {
    req.url = req.url.slice(4);
  }
  next();
});
app.use(express.json());
app.use(cors({
  origin: (origin, callback) => {
    const isStorefrontPreview = /^https:\/\/ecomfrontend-[a-z0-9-]+\.vercel\.app$/i.test(origin || '');
    callback(null, !origin || allowedOrigins.has(origin) || isStorefrontPreview);
  },
  credentials: true,
}));
app.use((req, res, next) => {
  const sendJson = res.json.bind(res);
  res.json = (body) => sendJson(rewriteLegacyImageUrls(body, API_PUBLIC_BASE_URL));
  next();
});
app.use('/images', express.static(path.join(__dirname, 'upload', 'images')));

mongoose.set('bufferCommands', false);

app.get('/', (req, res) => {
  res.json({ success: true, message: 'Express App is Running' });
});

app.get('/health', async (req, res) => {
  try {
    await connectToDatabase();
    res.json({ success: true, server: 'running', database: 'connected' });
  } catch (error) {
    console.error('MongoDB health check failed:', error.message);
    res.status(503).json({ success: false, server: 'running', database: 'disconnected' });
  }
});

const handleAdminLogin = (req, res) => {
  if (!ADMIN_PASSWORD || ADMIN_PASSWORD.length < 16) {
    return res.status(503).json({
      success: false,
      message: 'Admin login is not configured on this server.',
    });
  }

  const suppliedPassword = typeof req.body?.password === 'string'
    ? Buffer.from(req.body.password)
    : Buffer.alloc(0);
  const expectedPassword = Buffer.from(ADMIN_PASSWORD);
  if (suppliedPassword.length !== expectedPassword.length ||
      !crypto.timingSafeEqual(suppliedPassword, expectedPassword)) {
    return res.status(401).json({ success: false, message: 'Invalid admin password.' });
  }

  const token = jwt.sign({ admin: true }, JWT_SECRET, { expiresIn: '8h' });
  res.json({ success: true, token });
};

app.post('/admin/login', handleAdminLogin);
app.post('/admin-login', handleAdminLogin);

const MAX_PRODUCT_IMAGES = 10;
const MAX_UPLOAD_FILES = 1;
const MAX_IMAGE_SIZE = 4 * 1024 * 1024;
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { files: MAX_UPLOAD_FILES, fileSize: MAX_IMAGE_SIZE },
  fileFilter: (req, file, cb) => {
    if (!file.mimetype.startsWith('image/')) {
      return cb(new Error('Choose image files only'));
    }
    cb(null, true);
  },
});
const handleProductUpload = (req, res, next) => {
  upload.array('product', MAX_UPLOAD_FILES)(req, res, (error) => {
    if (error) {
      return res.status(400).json({ success: false, message: error.message });
    }
    next();
  });
};
app.post('/upload', fetchAdmin, (req, res, next) => {
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    return res.status(503).json({
      success: false,
      message: 'Image storage is not configured on this server.',
    });
  }
  handleProductUpload(req, res, next);
}, async (req, res) => {
  if (!req.files?.length) {
    return res.status(400).json({ success: false, message: 'Choose at least one product image' });
  }

  try {
    const { put } = await import('@vercel/blob');
    const imageUrls = await Promise.all(req.files.map(async (file) => {
      const extension = path.extname(file.originalname);
      const blob = await put(`products/${crypto.randomUUID()}${extension}`, file.buffer, {
        access: 'public',
        contentType: file.mimetype,
      });
      return blob.url;
    }));

    res.json({ success: true, image_urls: imageUrls, image_url: imageUrls[0] });
  } catch (error) {
    console.error('Product image upload failed:', error.message);
    res.status(502).json({ success: false, message: 'Could not store product images.' });
  }
});

const MAX_PRODUCT_MODEL_SIZE = 4 * 1024 * 1024;
const modelUpload = multer({
  storage: multer.memoryStorage(),
  limits: { files: 1, fileSize: MAX_PRODUCT_MODEL_SIZE },
  fileFilter: (req, file, cb) => {
    if (path.extname(file.originalname).toLowerCase() !== '.glb') {
      return cb(new Error('Choose a .glb model file. Convert .gltf files to GLB first.'));
    }
    cb(null, true);
  },
});
app.post('/upload-model', fetchAdmin, (req, res, next) => {
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    return res.status(503).json({
      success: false,
      message: '3D model storage is not configured on this server.',
    });
  }
  modelUpload.single('model')(req, res, (error) => {
    if (error) {
      return res.status(400).json({ success: false, message: error.message });
    }
    next();
  });
}, async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ success: false, message: 'Choose a .glb model file' });
  }
  if (!isValidGlbBuffer(req.file.buffer)) {
    return res.status(400).json({ success: false, message: 'The selected file is not a valid GLB 2.0 model' });
  }

  try {
    const { put } = await import('@vercel/blob');
    const blob = await put(`products/models/${crypto.randomUUID()}.glb`, req.file.buffer, {
      access: 'public',
      contentType: 'model/gltf-binary',
    });
    res.json({ success: true, model_url: blob.url });
  } catch (error) {
    console.error('Product 3D model upload failed:', error.message);
    res.status(502).json({ success: false, message: 'Could not store the 3D model.' });
  }
});

app.use((req, res, next) => {
  connectToDatabase().then(() => next()).catch((error) => {
    console.error('MongoDB request connection failed:', error.message);
    res.status(503).json({
      success: false,
      message: 'The database is currently unavailable. Please try again shortly.',
    });
  });
});

// Enhanced Product Schema with sizes
const productSchema = new mongoose.Schema({
  id: {
    type: Number,
    required: true,
    unique: true,
  },
  name: {
    type: String,
    required: true,
  },
  image: {
    type: String,
    required: true,
  },
  images: {
    type: [String],
    default: [],
  },
  modelUrl: {
    type: String,
    default: '',
    maxlength: 2048,
  },
  description: {
    type: String,
    default: '',
    maxlength: 4000,
  },
  reviews: [{
    customerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    customerName: { type: String, required: true, maxlength: 80 },
    rating: { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String, required: true, maxlength: 1000 },
    createdAt: { type: Date, default: Date.now },
  }],
  specifications: [{
    name: String,
    value: String,
  }],
  variants: [{
    label: String,
    stock: Number,
  }],
  stock: {
    type: Number,
    default: 0,
  },
  category: {
    type: String,
    required: true,
  },
  subcategory: {
    type: String,
    default: '',
  },
  vendorId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Vendor',
    default: null,
  },
  vendorCost: {
    type: Number,
    min: 0,
    default: null,
  },
  expiryDate: {
    type: String,
    default: '',
    maxlength: 10,
    match: /^$|^\d{4}-\d{2}-\d{2}$/,
  },
  new_price: {
    type: Number,
    required: true,
  },
  old_price: {
    type: Number,
    required: true,
  },
  sizes: [{
    size: String,
    stock: Number
  }],
  date: {
    type: Date,
    default: Date.now,
  },
  available: {
    type: Boolean,
    default: true,
  },
});
productSchema.index({ category: 1, vendorId: 1 }, { name: 'products_by_category_vendor' });
const Product = mongoose.model('Product', productSchema);
const SequenceCounter = mongoose.model('SequenceCounter', new mongoose.Schema({
  _id: String,
  value: { type: Number, required: true },
}, { versionKey: false }), 'sequencecounters');

const subcategorySchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 80 },
  slug: { type: String, required: true },
});
subcategorySchema.add({ subcategories: [subcategorySchema] });
const Category = mongoose.model('Category', new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 80 },
  slug: { type: String, required: true, unique: true },
  purchaseMode: { type: String, enum: ['checkout', 'inquiry'], default: 'checkout' },
  subcategories: [subcategorySchema],
}));
const Vendor = mongoose.model('Vendor', new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 120 },
  businessName: { type: String, trim: true, maxlength: 120, default: '' },
  email: { type: String, trim: true, lowercase: true, maxlength: 254, default: '' },
  phone: { type: String, trim: true, maxlength: 40, default: '' },
  address: { type: String, trim: true, maxlength: 500, default: '' },
  notes: { type: String, trim: true, maxlength: 1000, default: '' },
  shippingLeadTime: { type: String, trim: true, maxlength: 120, default: '' },
  otherDetails: { type: String, trim: true, maxlength: 1000, default: '' },
}, { timestamps: true }));
const StoreSettings = mongoose.model('StoreSettings', new mongoose.Schema({
  key: { type: String, required: true, unique: true, default: 'store' },
  shippingFee: { type: Number, required: true, min: 0, default: DEFAULT_STORE_SETTINGS.shippingFee },
  freeShippingThreshold: {
    type: Number,
    required: true,
    min: 0,
    default: DEFAULT_STORE_SETTINGS.freeShippingThreshold,
  },
  orderDiscountPercent: {
    type: Number,
    required: true,
    min: 0,
    max: 100,
    default: DEFAULT_STORE_SETTINGS.orderDiscountPercent,
  },
}, { timestamps: true }));

const getStoreSettings = async (session) => {
  let settingsQuery = StoreSettings.findOne({ key: 'store' });
  if (session) settingsQuery = settingsQuery.session(session);
  const savedSettings = await settingsQuery.lean();
  return {
    ...DEFAULT_STORE_SETTINGS,
    ...(savedSettings || {}),
  };
};

app.get('/store-settings', async (req, res) => {
  try {
    const settings = await getStoreSettings();
    res.json({
      success: true,
      settings: {
        shippingFee: settings.shippingFee,
        freeShippingThreshold: settings.freeShippingThreshold,
        orderDiscountPercent: settings.orderDiscountPercent,
      },
    });
  } catch (error) {
    console.error('Error fetching store settings:', error);
    res.status(500).json({ success: false, message: 'Could not load store settings' });
  }
});

app.put('/store-settings', fetchAdmin, async (req, res) => {
  try {
    const settings = normalizeStoreSettings(req.body);
    const savedSettings = await StoreSettings.findOneAndUpdate(
      { key: 'store' },
      { $set: settings, $setOnInsert: { key: 'store' } },
      { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
    ).lean();
    res.json({
      success: true,
      settings: {
        shippingFee: savedSettings.shippingFee,
        freeShippingThreshold: savedSettings.freeShippingThreshold,
        orderDiscountPercent: savedSettings.orderDiscountPercent,
      },
    });
  } catch (error) {
    console.error('Error updating store settings:', error);
    res.status(error.status || 500).json({
      success: false,
      message: error.status ? error.message : 'Could not save store settings',
    });
  }
});

const createSlug = (value) => value
  .trim()
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, '-')
  .replace(/^-|-$/g, '');

const formatCategory = (category) => ({
  id: category._id.toString(),
  name: category.name,
  slug: category.slug,
  purchaseMode: category.purchaseMode || 'checkout',
  subcategories: category.subcategories.map((subcategory) => ({
    id: subcategory._id.toString(),
    name: subcategory.name,
    slug: subcategory.slug,
    path: subcategory.slug,
    subcategories: formatSubcategories(subcategory.subcategories, subcategory.slug),
  })),
});

const formatSubcategories = (subcategories, parentPath) => subcategories.map((subcategory) => {
  const path = `${parentPath}/${subcategory.slug}`;
  return {
    id: subcategory._id.toString(),
    name: subcategory.name,
    slug: subcategory.slug,
    path,
    subcategories: formatSubcategories(subcategory.subcategories || [], path),
  };
});

const findSubcategoryById = (subcategories, id, parent = null) => {
  for (const subcategory of subcategories) {
    if (subcategory._id.toString() === id) return { subcategory, parent };
    const match = findSubcategoryById(subcategory.subcategories || [], id, subcategory);
    if (match) return match;
  }
  return null;
};

const findSubcategoryPath = (subcategories, id, parents = []) => {
  for (const subcategory of subcategories) {
    const path = [...parents, subcategory.slug];
    if (subcategory._id.toString() === id) return path.join('/');
    const nestedPath = findSubcategoryPath(subcategory.subcategories || [], id, path);
    if (nestedPath) return nestedPath;
  }
  return '';
};

const getSubcategoryNamePath = (subcategories, path) => {
  if (!path) return '';
  let children = subcategories;
  const names = [];
  for (const slug of path.split('/')) {
    const subcategory = children.find((entry) => entry.slug === slug);
    if (!subcategory) return path;
    names.push(subcategory.name);
    children = subcategory.subcategories || [];
  }
  return names.join(' / ');
};

const reserveProductId = async () => {
  const highestProduct = await Product.findOne({}).sort({ id: -1 }).select('id').lean();
  const minimumSequence = Math.max(0, Math.floor(highestProduct?.id || 0));
  try {
    await SequenceCounter.updateOne(
      { _id: 'product' },
      { $max: { value: minimumSequence } },
      { upsert: true, setDefaultsOnInsert: false }
    );
  } catch (error) {
    if (error.code !== 11000) throw error;
  }

  const counter = await SequenceCounter.findOneAndUpdate(
    { _id: 'product' },
    { $inc: { value: 1 } },
    { new: true, upsert: true, setDefaultsOnInsert: false }
  );
  if (!Number.isInteger(counter?.value) || counter.value < 1) {
    throw new Error('Could not reserve a unique product ID');
  }
  return counter.value;
};

const formatVendor = (vendor, productCount = 0) => ({
  id: vendor._id.toString(),
  name: vendor.name,
  businessName: vendor.businessName || '',
  email: vendor.email || '',
  phone: vendor.phone || '',
  address: vendor.address || '',
  notes: vendor.notes || '',
  shippingLeadTime: vendor.shippingLeadTime || '',
  otherDetails: vendor.otherDetails || '',
  productCount,
});

const normalizeVendorInput = (body) => {
  body = body || {};
  const vendor = {
    name: typeof body.name === 'string' ? body.name.trim() : '',
    businessName: typeof body.businessName === 'string' ? body.businessName.trim() : '',
    email: typeof body.email === 'string' ? body.email.trim().toLowerCase() : '',
    phone: typeof body.phone === 'string' ? body.phone.trim() : '',
    address: typeof body.address === 'string' ? body.address.trim() : '',
    notes: typeof body.notes === 'string' ? body.notes.trim() : '',
    shippingLeadTime: typeof body.shippingLeadTime === 'string' ? body.shippingLeadTime.trim() : '',
    otherDetails: typeof body.otherDetails === 'string' ? body.otherDetails.trim() : '',
  };
  if (!vendor.name || vendor.name.length > 120 || vendor.businessName.length > 120 ||
      vendor.email.length > 254 || vendor.phone.length > 40 ||
      vendor.address.length > 500 || vendor.notes.length > 1000 ||
      vendor.shippingLeadTime.length > 120 || vendor.otherDetails.length > 1000 ||
      (vendor.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(vendor.email))) {
    return null;
  }
  return vendor;
};

app.get('/vendors', fetchAdmin, async (req, res) => {
  try {
    const [vendors, counts] = await Promise.all([
      Vendor.find({}).sort({ name: 1 }).lean(),
      Product.aggregate([
        { $match: { vendorId: { $ne: null } } },
        { $group: { _id: '$vendorId', count: { $sum: 1 } } },
      ]),
    ]);
    const countByVendor = new Map(counts.map(({ _id, count }) => [_id.toString(), count]));
    res.json({
      success: true,
      vendors: vendors.map((vendor) => formatVendor(vendor, countByVendor.get(vendor._id.toString()) || 0)),
    });
  } catch (error) {
    console.error('Error fetching vendors:', error);
    res.status(500).json({ success: false, message: 'Could not load vendors' });
  }
});

app.post('/vendors', fetchAdmin, async (req, res) => {
  try {
    const vendorInput = normalizeVendorInput(req.body);
    if (!vendorInput) {
      return res.status(400).json({ success: false, message: 'Enter a valid vendor name and contact details' });
    }
    const vendor = await Vendor.create(vendorInput);
    res.status(201).json({ success: true, vendor: formatVendor(vendor) });
  } catch (error) {
    console.error('Error creating vendor:', error);
    res.status(500).json({ success: false, message: 'Could not create vendor' });
  }
});

app.put('/vendors/:id', fetchAdmin, async (req, res) => {
  try {
    const vendorInput = normalizeVendorInput(req.body);
    if (!mongoose.isValidObjectId(req.params.id) || !vendorInput) {
      return res.status(400).json({ success: false, message: 'Enter a valid vendor name and contact details' });
    }
    const vendor = await Vendor.findByIdAndUpdate(
      req.params.id,
      vendorInput,
      { new: true, runValidators: true }
    ).lean();
    if (!vendor) {
      return res.status(404).json({ success: false, message: 'Vendor not found' });
    }
    const productCount = await Product.countDocuments({ vendorId: vendor._id });
    res.json({ success: true, vendor: formatVendor(vendor, productCount) });
  } catch (error) {
    console.error('Error updating vendor:', error);
    res.status(500).json({ success: false, message: 'Could not update vendor' });
  }
});

app.delete('/vendors/:id', fetchAdmin, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'A valid vendor ID is required' });
    }
    const vendor = await Vendor.findById(req.params.id);
    if (!vendor) {
      return res.status(404).json({ success: false, message: 'Vendor not found' });
    }
    if (await Product.exists({ vendorId: vendor._id })) {
      return res.status(409).json({
        success: false,
        message: "Move or remove this vendor's products before deleting it",
      });
    }
    await vendor.deleteOne();
    res.json({ success: true });
  } catch (error) {
    console.error('Error deleting vendor:', error);
    res.status(500).json({ success: false, message: 'Could not delete vendor' });
  }
});

app.get('/categories', async (req, res) => {
  try {
    const categories = await Category.find({}).sort({ name: 1 });
    res.json({ success: true, categories: categories.map(formatCategory) });
  } catch (error) {
    console.error('Error fetching categories:', error);
    res.status(500).json({ success: false, message: 'Could not load categories' });
  }
});

app.post('/categories', fetchAdmin, async (req, res) => {
  try {
    const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
    const purchaseMode = req.body.purchaseMode || 'checkout';
    const slug = createSlug(name);
    if (!name || name.length > 80 || !slug) {
      return res.status(400).json({ success: false, message: 'Enter a category name up to 80 characters' });
    }
    if (!['checkout', 'inquiry'].includes(purchaseMode)) {
      return res.status(400).json({ success: false, message: 'Choose a valid purchase mode' });
    }

    const category = await Category.create({ name, slug, purchaseMode });
    res.status(201).json({ success: true, category: formatCategory(category) });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ success: false, message: 'A category with that name already exists' });
    }
    console.error('Error creating category:', error);
    res.status(500).json({ success: false, message: 'Could not create category' });
  }
});

app.put('/categories/:id', fetchAdmin, async (req, res) => {
  try {
    const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
    const purchaseMode = req.body.purchaseMode;
    if (!mongoose.isValidObjectId(req.params.id) || !name || name.length > 80 ||
        (purchaseMode !== undefined && !['checkout', 'inquiry'].includes(purchaseMode))) {
      return res.status(400).json({ success: false, message: 'Enter a valid category name up to 80 characters' });
    }

    const otherCategories = await Category.find({ _id: { $ne: req.params.id } }).select('name').lean();
    if (otherCategories.some((category) => category.name.toLowerCase() === name.toLowerCase())) {
      return res.status(409).json({ success: false, message: 'A category with that name already exists' });
    }

    const updates = { name };
    if (purchaseMode !== undefined) updates.purchaseMode = purchaseMode;
    const category = await Category.findByIdAndUpdate(
      req.params.id,
      updates,
      { new: true, runValidators: true }
    );
    if (!category) {
      return res.status(404).json({ success: false, message: 'Category not found' });
    }
    res.json({ success: true, category: formatCategory(category) });
  } catch (error) {
    console.error('Error updating category:', error);
    res.status(500).json({ success: false, message: 'Could not update category' });
  }
});

app.delete('/categories/:id', fetchAdmin, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'A valid category ID is required' });
    }

    const category = await Category.findById(req.params.id);
    if (!category) {
      return res.status(404).json({ success: false, message: 'Category not found' });
    }
    if (await Product.exists({ category: category.slug })) {
      return res.status(409).json({
        success: false,
        message: "Move or remove this category's products before deleting it",
      });
    }

    await category.deleteOne();
    res.json({ success: true });
  } catch (error) {
    console.error('Error deleting category:', error);
    res.status(500).json({ success: false, message: 'Could not delete category' });
  }
});

app.post('/categories/:id/subcategories', fetchAdmin, async (req, res) => {
  try {
    const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
    const slug = createSlug(name);
    const parentId = req.body.parentId || '';
    if (!mongoose.isValidObjectId(req.params.id) || !name || name.length > 80 || !slug) {
      return res.status(400).json({ success: false, message: 'Enter a subcategory name up to 80 characters' });
    }
    if (parentId && !mongoose.isValidObjectId(parentId)) {
      return res.status(400).json({ success: false, message: 'Choose a valid parent subcategory' });
    }

    const category = await Category.findById(req.params.id);
    if (!category) {
      return res.status(404).json({ success: false, message: 'Category not found' });
    }
    const parent = parentId
      ? findSubcategoryById(category.subcategories, parentId)?.subcategory
      : null;
    if (parentId && !parent) {
      return res.status(404).json({ success: false, message: 'Parent subcategory not found' });
    }
    const siblings = parent ? parent.subcategories : category.subcategories;
    if (siblings.some((subcategory) => subcategory.slug === slug)) {
      return res.status(409).json({ success: false, message: 'That subcategory already exists' });
    }

    siblings.push({ name, slug });
    await category.save();
    res.status(201).json({ success: true, category: formatCategory(category) });
  } catch (error) {
    console.error('Error creating subcategory:', error);
    res.status(500).json({ success: false, message: 'Could not create subcategory' });
  }
});

app.put('/categories/:id/subcategories/:subcategoryId', fetchAdmin, async (req, res) => {
  try {
    const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
    if (!mongoose.isValidObjectId(req.params.id) ||
        !mongoose.isValidObjectId(req.params.subcategoryId) || !name || name.length > 80) {
      return res.status(400).json({ success: false, message: 'Enter a valid subcategory name' });
    }

    const category = await Category.findById(req.params.id);
    const match = category && findSubcategoryById(category.subcategories, req.params.subcategoryId);
    if (!match) {
      return res.status(404).json({ success: false, message: 'Subcategory not found' });
    }
    const { subcategory, parent } = match;
    const siblings = parent ? parent.subcategories : category.subcategories;
    if (siblings.some((entry) =>
      entry._id.toString() !== subcategory.id && entry.name.toLowerCase() === name.toLowerCase()
    )) {
      return res.status(409).json({ success: false, message: 'That subcategory already exists' });
    }
    subcategory.name = name;
    await category.save();
    res.json({ success: true, category: formatCategory(category) });
  } catch (error) {
    console.error('Error updating subcategory:', error);
    res.status(500).json({ success: false, message: 'Could not update subcategory' });
  }
});

app.delete('/categories/:id/subcategories/:subcategoryId', fetchAdmin, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id) ||
        !mongoose.isValidObjectId(req.params.subcategoryId)) {
      return res.status(400).json({ success: false, message: 'A valid subcategory ID is required' });
    }

    const category = await Category.findById(req.params.id);
    const match = category && findSubcategoryById(category.subcategories, req.params.subcategoryId);
    if (!match) {
      return res.status(404).json({ success: false, message: 'Subcategory not found' });
    }
    const subcategoryPath = findSubcategoryPath(category.subcategories, req.params.subcategoryId);
    const productPath = new RegExp(`^${subcategoryPath}(?:/|$)`);
    if (await Product.exists({ category: category.slug, subcategory: productPath })) {
      return res.status(409).json({
        success: false,
        message: "Move or remove this subcategory's products before deleting it",
      });
    }

    match.subcategory.deleteOne();
    await category.save();
    res.json({ success: true, category: formatCategory(category) });
  } catch (error) {
    console.error('Error deleting subcategory:', error);
    res.status(500).json({ success: false, message: 'Could not delete subcategory' });
  }
});

app.post('/addproduct', fetchAdmin, async (req, res) => {
  try {
    const { name, category, subcategory } = req.body;
    const requestedVendorId = req.body.vendorId || null;
    const vendorCost = normalizeProductVendorCost(req.body.vendorCost);
    const expiryDate = req.body.expiryDate === undefined || req.body.expiryDate === null
      ? ''
      : req.body.expiryDate;
    const newPrice = Number(req.body.new_price);
    const oldPrice = req.body.old_price === '' || req.body.old_price === undefined
      ? newPrice
      : Number(req.body.old_price);
    const description = typeof req.body.description === 'string' ? req.body.description.trim() : '';
    const modelUrl = req.body.modelUrl === undefined || req.body.modelUrl === null
      ? ''
      : typeof req.body.modelUrl === 'string' ? req.body.modelUrl.trim() : null;
    const images = Array.isArray(req.body.images) ? req.body.images : [req.body.image].filter(Boolean);
    const selectedCategory = await Category.findOne({ slug: category });
    const selectedSubcategory = findSubcategoryByPath(
      selectedCategory?.subcategories || [],
      subcategory
    );
    if (requestedVendorId && !mongoose.isValidObjectId(requestedVendorId)) {
      return res.status(400).json({ success: false, message: 'Choose a valid vendor' });
    }
    const selectedVendor = requestedVendorId
      ? await Vendor.findById(requestedVendorId).select('_id')
      : null;
    let productOptions;

    try {
      productOptions = normalizeProductOptions({
        stock: req.body.stock === undefined ? 0 : Number(req.body.stock),
        variants: req.body.variants || [],
        specifications: req.body.specifications || [],
      });
    } catch (error) {
      return res.status(400).json({ success: false, message: error.message });
    }

    if (!name?.trim() || !images.length || images.length > MAX_PRODUCT_IMAGES ||
        images.some((image) => typeof image !== 'string' || !image.trim()) ||
        !selectedCategory || (subcategory && !selectedSubcategory) ||
        (requestedVendorId && !selectedVendor) ||
        description.length > 4000 ||
        !Number.isFinite(newPrice) || newPrice < 0 ||
        !Number.isFinite(oldPrice) || oldPrice < 0) {
      return res.status(400).json({
        success: false,
        message: 'Enter a product name, category, up to 10 images, and valid prices',
      });
    }
    if (newPrice > oldPrice) {
      return res.status(400).json({ success: false, message: 'Sale price cannot exceed regular price' });
    }
    if (modelUrl === null || !isValidProductModelUrl(modelUrl)) {
      return res.status(400).json({ success: false, message: 'Enter a valid HTTPS URL for the 3D model' });
    }
    if (!vendorCost.valid || !isValidProductExpiryDate(expiryDate)) {
      return res.status(400).json({
        success: false,
        message: 'Enter a non-negative vendor cost and a valid expiry date',
      });
    }

    const newProduct = new Product({
      id: await reserveProductId(),
      name: name.trim(),
      image: images[0].trim(),
      images: images.map((image) => image.trim()),
      modelUrl,
      description,
      ...productOptions,
      category,
      subcategory: subcategory || '',
      vendorId: selectedVendor?._id || null,
      vendorCost: vendorCost.value,
      expiryDate,
      new_price: newPrice,
      old_price: oldPrice,
    });

    await newProduct.save();

    res.json({
      success: true,
      product: newProduct,
    });
  } catch (error) {
    console.error(" Error adding product:", error);
    if (error.code === 11000) {
      const isIdConflict = Boolean(error.keyPattern?.id);
      return res.status(409).json({
        success: false,
        message: isIdConflict
          ? 'A product ID conflict occurred. Please retry the save.'
          : 'A conflicting product record already exists.',
      });
    }
    res.status(500).json({ success: false, message: error.message });
  }
});

// API for deleting product
app.post('/removeproduct', fetchAdmin, async (req, res) => {
  try {
    const id = Number(req.body.id);
    if (!Number.isInteger(id) || id < 1) {
      return res.status(400).json({ success: false, message: 'A valid product ID is required' });
    }

    const product = await Product.findOneAndDelete({ id });
    if (!product) {
      return res.status(404).json({ success: false, message: 'Product not found' });
    }

    res.json({
      success: true,
      name: product.name
    });
  } catch (error) {
    console.error(" Error removing product:", error);
    res.status(500).json({ success: false, message: error.message });
  }
});

app.put('/updateproduct/:id', fetchAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const { name, category, subcategory } = req.body;
    const requestedVendorId = req.body.vendorId || null;
    const newPrice = Number(req.body.new_price);
    const oldPrice = Number(req.body.old_price);
    const selectedCategory = await Category.findOne({ slug: category });
    const selectedSubcategory = findSubcategoryByPath(
      selectedCategory?.subcategories || [],
      subcategory
    );
    const existingProduct = await Product.findOne({ id });
    const modelUrl = req.body.modelUrl === undefined
      ? existingProduct?.modelUrl || ''
      : req.body.modelUrl === null
        ? ''
        : typeof req.body.modelUrl === 'string' ? req.body.modelUrl.trim() : null;
    const vendorCost = normalizeProductVendorCost(
      req.body.vendorCost,
      existingProduct?.vendorCost ?? null
    );
    const expiryDate = req.body.expiryDate === undefined
      ? existingProduct?.expiryDate || ''
      : req.body.expiryDate || '';
    if (requestedVendorId && !mongoose.isValidObjectId(requestedVendorId)) {
      return res.status(400).json({ success: false, message: 'Choose a valid vendor' });
    }
    const selectedVendor = requestedVendorId
      ? await Vendor.findById(requestedVendorId).select('_id')
      : null;
    const images = req.body.images === undefined
      ? existingProduct?.images?.length ? existingProduct.images : [req.body.image || existingProduct?.image]
      : req.body.images;

    if (!Number.isInteger(id) || id < 1 || !name?.trim() || !Array.isArray(images) ||
        !images.length || images.length > MAX_PRODUCT_IMAGES ||
        images.some((image) => typeof image !== 'string' || !image.trim()) ||
        !selectedCategory || (subcategory && !selectedSubcategory) ||
        (requestedVendorId && !selectedVendor) ||
        !Number.isFinite(newPrice) || newPrice < 0 ||
        !Number.isFinite(oldPrice) || oldPrice < 0 ||
        !vendorCost.valid || !isValidProductExpiryDate(expiryDate)) {
      return res.status(400).json({
        success: false,
        message: 'Enter a valid product name, up to 10 images, category, and valid prices and expiry',
      });
    }
    if (newPrice > oldPrice) {
      return res.status(400).json({ success: false, message: 'Sale price cannot exceed regular price' });
    }
    if (modelUrl === null || !isValidProductModelUrl(modelUrl)) {
      return res.status(400).json({ success: false, message: 'Enter a valid HTTPS URL for the 3D model' });
    }
    if (req.body.available !== undefined && typeof req.body.available !== 'boolean') {
      return res.status(400).json({ success: false, message: 'Product availability must be true or false' });
    }

    if (!existingProduct) {
      return res.status(404).json({ success: false, message: 'Product not found' });
    }

    existingProduct.name = name.trim();
    existingProduct.image = images[0].trim();
    existingProduct.images = images.map((image) => image.trim());
    existingProduct.modelUrl = modelUrl;
    existingProduct.category = category;
    existingProduct.subcategory = subcategory || '';
    existingProduct.vendorId = selectedVendor?._id || null;
    existingProduct.vendorCost = vendorCost.value;
    existingProduct.expiryDate = expiryDate;
    existingProduct.new_price = newPrice;
    existingProduct.old_price = oldPrice;
    if (req.body.available !== undefined) {
      existingProduct.available = req.body.available;
    }
    if (req.body.description !== undefined) {
      if (typeof req.body.description !== 'string' || req.body.description.length > 4000) {
        return res.status(400).json({ success: false, message: 'Product description must be 4000 characters or fewer' });
      }
      existingProduct.description = req.body.description.trim();
    }
    if (req.body.stock !== undefined || req.body.variants !== undefined ||
        req.body.specifications !== undefined) {
      try {
        const productOptions = normalizeProductOptions({
          stock: req.body.stock === undefined ? existingProduct.stock || 0 : Number(req.body.stock),
          variants: req.body.variants === undefined ? existingProduct.variants || [] : req.body.variants,
          specifications: req.body.specifications === undefined
            ? existingProduct.specifications || []
            : req.body.specifications,
        });
        Object.assign(existingProduct, productOptions);
      } catch (error) {
        return res.status(400).json({ success: false, message: error.message });
      }
    }
    const product = await existingProduct.save();

    res.json({ success: true, product });
  } catch (error) {
    console.error('Error updating product:', error);
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: 'This product already exists for the selected vendor and category.',
      });
    }
    res.status(500).json({ success: false, message: 'Could not update product' });
  }
});

const getProductsForCatalog = async (includeAdminDetails) => {
  const products = await Product.find(
    includeAdminDetails ? {} : { available: { $ne: false } }
  ).lean();
  const categorySlugs = [...new Set(products.map((product) => product.category).filter(Boolean))];
  const vendorIds = includeAdminDetails
    ? [...new Set(products.map((product) => product.vendorId?.toString()).filter(Boolean))]
    : [];
  const [categories, vendors] = await Promise.all([
    Category.find({ slug: { $in: categorySlugs } }).lean(),
    includeAdminDetails
      ? Vendor.find({ _id: { $in: vendorIds } }).select('name').lean()
      : Promise.resolve([]),
  ]);
  const categoryMap = new Map(categories.map((category) => [category.slug, category]));
  const vendorMap = new Map(vendors.map((vendor) => [vendor._id.toString(), vendor.name]));

  return products.map((product) => {
    const category = categoryMap.get(product.category);
    const { reviews = [], vendorId, vendorCost, expiryDate, nameKey, ...catalogProduct } = product;
    const reviewsCount = reviews.length;
    const averageRating = reviewsCount
      ? reviews.reduce((total, review) => total + Number(review.rating || 0), 0) / reviewsCount
      : 0;
    return {
      ...catalogProduct,
      reviewsCount,
      averageRating,
      category_name: category?.name || product.category,
      purchase_mode: category?.purchaseMode || 'checkout',
      subcategory_name: category
        ? getSubcategoryNamePath(category.subcategories || [], product.subcategory)
        : product.subcategory || '',
      ...(includeAdminDetails ? {
        vendorId: vendorId?.toString() || '',
        vendorCost: vendorCost ?? null,
        expiryDate: expiryDate || '',
        vendor_name: vendorId ? vendorMap.get(vendorId.toString()) || '' : '',
      } : {}),
    };
  });
};

app.get('/admin/products', fetchAdmin, async (req, res) => {
  try {
    res.json({ success: true, products: await getProductsForCatalog(true) });
  } catch (error) {
    console.error('Error fetching admin products:', error);
    res.status(500).json({ success: false, message: 'Could not load products' });
  }
});

app.get('/allproducts', async (req, res) => {
  try {
    console.log('All Products Fetched');
    res.json(await getProductsForCatalog(false));
  } catch (error) {
    console.error('Error fetching products:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

const User = mongoose.model('User', {
  name: {
    type: String,
    required: true,
  },
  username: {
    type: String,
    trim: true,
    lowercase: true,
    unique: true,
    sparse: true,
    minlength: 3,
    maxlength: 30,
    match: /^[a-z0-9._]+$/,
  },
  email: {
    type: String,
    required: true,
    unique: true,
  },
  googleId: {
    type: String,
    unique: true,
    sparse: true,
  },
  nameLastChangedAt: Date,
  usernameLastChangedAt: Date,
  emailLastChangedAt: Date,
  password: {
    type: String,
  },
  cartData: {
    type: Object,
    default: {}
  },
  date: {
    type: Date,
    default: Date.now,
  },
});

const SignupOtp = mongoose.model('SignupOtp', new mongoose.Schema({
  email: { type: String, required: true, unique: true },
  codeHash: { type: String, required: true },
  expiresAt: { type: Date, required: true, expires: 0 },
  lastSentAt: { type: Date, required: true },
  attempts: { type: Number, default: 0 },
}));

const ProfileEmailOtp = mongoose.model('ProfileEmailOtp', new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, required: true, unique: true },
  email: { type: String, required: true },
  codeHash: { type: String, required: true },
  expiresAt: { type: Date, required: true, expires: 0 },
  lastSentAt: { type: Date, required: true },
  attempts: { type: Number, default: 0 },
}));

const PasswordResetToken = mongoose.model('PasswordResetToken', new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
  tokenHash: { type: String, required: true },
  expiresAt: { type: Date, required: true, expires: 0 },
  lastSentAt: { type: Date, required: true },
}));

// Order Schema
const Order = mongoose.model("Order", {
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  name: String,
  phone: String,
  address: String,
  city: String,
  paymentMethod: String,
  stripeSessionId: String,
  stripePaymentIntentId: String,
  cardInfo: {
    type: new mongoose.Schema({
      cardHolder: String,
      cardNumber: String,
      expiryDate: String,
      cvc: String,
    }, { _id: false }),
    select: false,
  },
  products: [
    {
      productId: Number,
      name: String,
      price: Number,
      regularPrice: Number,
      discountPercent: Number,
      productDiscount: Number,
      quantity: Number,
      image: String,
      variant: String,
      size: String
    }
  ],
  subtotal: Number,
  productDiscount: Number,
  discountedSubtotal: Number,
  orderDiscountPercent: Number,
  orderDiscountAmount: Number,
  shippingFee: Number,
  totalPrice: Number,
  pricingAdjustments: [{
    subtotal: Number,
    productDiscount: Number,
    orderDiscountPercent: Number,
    orderDiscountAmount: Number,
    shippingFee: Number,
    totalPrice: Number,
    products: [{
      productId: Number,
      price: Number,
      regularPrice: Number,
      productDiscount: Number,
      quantity: Number,
    }],
    updatedAt: { type: Date, default: Date.now },
  }],
  status: { type: String, default: "Pending" },
  inventoryAllocations: [{
    productId: Number,
    optionType: String,
    option: String,
    quantity: Number,
  }],
  inventoryStatus: {
    type: String,
    enum: ['not_reserved', 'reserved', 'released'],
    default: 'not_reserved',
  },
  cancellationPending: { type: Boolean, default: false },
  date: { type: Date, default: Date.now },
});

const getOrderSnapshot = async (cartData, session) => {
  const productIds = [...new Set(Object.keys(cartData || {})
    .map((key) => parseCartKey(key)?.productId)
    .filter((id) => id !== undefined))];
  let productsQuery = Product.find({ id: { $in: productIds } });
  if (session) productsQuery = productsQuery.session(session);
  const products = await productsQuery.lean();
  const categorySlugs = [...new Set(products.map((product) => product.category).filter(Boolean))];
  let categoriesQuery = Category.find({ slug: { $in: categorySlugs } })
    .select('slug purchaseMode');
  if (session) categoriesQuery = categoriesQuery.session(session);
  const categories = await categoriesQuery.lean();
  const purchaseModes = new Map(categories.map((category) => [category.slug, category.purchaseMode]));
  products.forEach((product) => {
    product.purchaseMode = purchaseModes.get(product.category) || 'checkout';
  });
  return buildOrderSnapshot(cartData, products);
};

const getPricedOrderSnapshot = async (cartData, session) => {
  const snapshot = await getOrderSnapshot(cartData, session);
  const settings = await getStoreSettings(session);
  return {
    products: snapshot.products,
    ...calculateOrderPricing(snapshot.products, settings),
  };
};

const orderError = (message, status) => Object.assign(new Error(message), { status });

const withOrderTransaction = async (callback) => {
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await callback(session);
    });
    return result;
  } catch (error) {
    if (error.code === 20 ||
        /Transaction numbers are only allowed on a replica set member or mongos/i.test(error.message || '')) {
      throw orderError(
        'MongoDB transactions are required for checkout. Configure MongoDB as a replica set; standalone MongoDB is not supported.',
        503
      );
    }
    throw error;
  } finally {
    await session.endSession();
  }
};

const notifyOwnerOfNewOrder = async (order) => {
  try {
    const result = await sendNewOrderWhatsAppNotification(order);
    if (result.sent) {
      console.log('WhatsApp new-order notification accepted by API:', order._id);
      return;
    }
    console.error(`WhatsApp new-order notification was not sent for order ${order._id}: ${result.reason}`);
  } catch (error) {
    console.error(`WhatsApp new-order notification failed for order ${order._id}:`, error.message);
  }
};

const normalizeEmail = (email) => typeof email === 'string' ? email.trim().toLowerCase() : '';
const getAvailableGoogleUsername = async (email, userId) => {
  const emailName = email.split('@')[0].toLowerCase().replace(/[^a-z0-9._]/g, '').slice(0, 30);
  const base = emailName.length >= 3 ? emailName : 'googleuser';
  const isAvailable = async (username) => {
    const query = { username };
    if (userId) {
      query._id = { $ne: userId };
    }
    return !await User.exists(query);
  };

  if (await isAvailable(base)) {
    return base;
  }

  for (let attempt = 0; attempt < 20; attempt++) {
    const suffix = String(crypto.randomInt(1000, 10_000));
    const username = `${base.slice(0, 30 - suffix.length)}${suffix}`;
    if (await isAvailable(username)) {
      return username;
    }
  }

  throw new Error('Could not generate a unique username for the Google account. Please try again.');
};
const saveGoogleUser = async (user, email) => {
  for (let attempt = 0; attempt < 5; attempt++) {
    if (!user.username) {
      user.username = await getAvailableGoogleUsername(email, user._id);
    }
    try {
      await user.save();
      return;
    } catch (error) {
      if (error.code !== 11000 || !error.keyPattern?.username) {
        throw error;
      }
      user.username = undefined;
    }
  }
  throw new Error('Could not save a unique username for the Google account.');
};
const PROFILE_EDIT_INTERVAL_MS = 7 * 24 * 60 * 60 * 1000;
const PROFILE_NAME_EDIT_INTERVAL_MS = 24 * 60 * 60 * 1000;
const hashSignupOtp = (email, otp) =>
  crypto.createHmac('sha256', JWT_SECRET).update(`${email}:${otp}`).digest('hex');
const hashProfileEmailOtp = (userId, email, otp) =>
  crypto.createHmac('sha256', JWT_SECRET).update(`profile-email:${userId}:${email}:${otp}`).digest('hex');
const hashPasswordResetToken = (token) =>
  crypto.createHmac('sha256', JWT_SECRET).update(`password-reset:${token}`).digest('hex');
const SIGNUP_OTP_GENERIC_MESSAGE = 'If these details are eligible, a verification code will be sent. If you recently requested a code, wait one minute before trying again.';
const PASSWORD_RESET_GENERIC_MESSAGE = 'If an account exists for that email, a password reset link will be sent.';

app.post('/send-signup-otp', async (req, res) => {
  const email = normalizeEmail(req.body?.email);
  const username = typeof req.body?.username === 'string'
    ? req.body.username.trim().toLowerCase()
    : '';
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(email)) {
    return res.status(400).json({ success: false, error: 'Enter a valid email address.' });
  }
  if (!/^[a-z0-9._]{3,30}$/.test(username)) {
    return res.status(400).json({
      success: false,
      error: 'Choose a username with 3–30 letters, numbers, dots, or underscores.',
    });
  }

  const smtpHost = process.env.SMTP_HOST;
  const smtpUser = process.env.SMTP_USER;
  const smtpPass = process.env.SMTP_PASS;
  const smtpFrom = process.env.SMTP_FROM || smtpUser;
  const smtpPort = Number(process.env.SMTP_PORT || 587);
  const smtpSecure = process.env.SMTP_SECURE === 'true';
  if (!smtpHost || !smtpUser || !smtpPass || !smtpFrom ||
      !Number.isInteger(smtpPort) || smtpPort < 1 || smtpPort > 65535) {
    return res.status(503).json({
      success: false,
      error: 'Email delivery is not configured. Please contact the store administrator.',
    });
  }
  
  try {
    const [existingEmail, existingUsername] = await Promise.all([
      User.exists({ email }),
      User.exists({ username }),
    ]);
    if (existingEmail) {
      return res.status(409).json({ success: false, error: 'Email is already registered. Use another email address.' });
    }
    if (existingUsername) {
      return res.status(409).json({ success: false, error: 'Username is already taken. Choose another username.' });
    }
  } catch (error) {
    console.error('Signup availability check failed:', error);
    return res.status(500).json({ success: false, error: 'Could not check email and username availability.' });
  }

  try {
    const now = new Date();
    const currentOtp = await SignupOtp.findOne({ email });
    if (currentOtp && currentOtp.lastSentAt.getTime() > now.getTime() - 60_000) {
      return res.json({ success: true, message: SIGNUP_OTP_GENERIC_MESSAGE });
    }

    const otp = crypto.randomInt(0, 1_000_000).toString().padStart(6, '0');
    await SignupOtp.findOneAndUpdate(
      { email },
      {
        email,
        codeHash: hashSignupOtp(email, otp),
        expiresAt: new Date(now.getTime() + 10 * 60_000),
        lastSentAt: now,
        attempts: 0,
      },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    );

    try {
      const transporter = nodemailer.createTransport({
        host: smtpHost,
        port: smtpPort,
        secure: smtpSecure,
        auth: { user: smtpUser, pass: smtpPass },
      });
      await transporter.sendMail({
        from: smtpFrom,
        to: email,
        subject: 'Your Matrix signup verification code',
        text: `Your signup verification code is ${otp}. It expires in 10 minutes.`,
        html: `<p>Your signup verification code is <strong>${otp}</strong>.</p><p>It expires in 10 minutes.</p>`,
      });
    } catch (error) {
      await SignupOtp.deleteOne({ email, codeHash: hashSignupOtp(email, otp) });
      console.error('Signup verification email delivery failed:', error.message);
      return res.status(502).json({
        success: false,
        error: 'Could not send the verification email. Please try again later.',
      });
    }

    return res.json({ success: true, message: SIGNUP_OTP_GENERIC_MESSAGE });
  } catch (error) {
    console.error('Signup verification request failed:', error);
    return res.status(500).json({ success: false, error: 'Could not send a verification code.' });
  }
});

// Signup API
app.post('/signup', async (req, res) => {
  try {
    const { name, password, confirmPassword, otp } = req.body || {};
    const username = typeof req.body?.username === 'string'
      ? req.body.username.trim().toLowerCase()
      : '';
    const email = normalizeEmail(req.body?.email);

    if (typeof name !== 'string' || !name.trim() || name.trim().length > 80 ||
        !/^[a-z0-9._]{3,30}$/.test(username) || !email ||
        typeof password !== 'string' || !password ||
        typeof confirmPassword !== 'string' || !confirmPassword) {
      return res.status(400).json({
        success: false,
        error: 'Enter a name, a username (3–30 letters, numbers, dots, or underscores), email, and both password fields.',
      });
    }

    if (password.length < 8 || Buffer.byteLength(password, 'utf8') > 72) {
      return res.status(400).json({
        success: false,
        error: 'Use a password between 8 and 72 bytes.',
      });
    }
    if (password !== confirmPassword) {
      return res.status(400).json({ success: false, error: 'Password and confirm password must match.' });
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return res.status(400).json({ success: false, error: "Invalid email format" });
    }

    if (typeof otp !== 'string' || !/^\d{6}$/.test(otp)) {
      return res.status(400).json({ success: false, error: 'Enter the six-digit verification code.' });
    }

    const verification = await SignupOtp.findOneAndUpdate(
      {
        email,
        expiresAt: { $gt: new Date() },
        attempts: { $lt: 5 },
      },
      { $inc: { attempts: 1 } },
      { new: true },
    );
    if (!verification) {
      return res.status(400).json({
        success: false,
        error: 'The verification code is invalid or expired. Request a new code and try again.',
      });
    }

    const expectedHash = Buffer.from(verification.codeHash, 'hex');
    const suppliedHash = Buffer.from(hashSignupOtp(email, otp), 'hex');
    if (expectedHash.length !== suppliedHash.length ||
        !crypto.timingSafeEqual(expectedHash, suppliedHash)) {
      return res.status(400).json({
        success: false,
        error: 'The verification code is invalid or expired. Request a new code and try again.',
      });
    }

    const [existingEmail, existingUsername] = await Promise.all([
      User.exists({ email }),
      User.exists({ username }),
    ]);
    if (existingEmail) {
      return res.status(400).json({ success: false, error: 'Email already exists.' });
    }
    if (existingUsername) {
      return res.status(409).json({ success: false, error: 'That username is already taken. Choose another one.' });
    }

    // Create default cart data safely
    let cart = {};
    for (let i = 0; i < 300; i++) {
      cart[i] = 0;
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const user = new User({
      name: name.trim(),
      username,
      email,
      password: passwordHash,
      cartData: cart,
    });

    await user.save();
    await SignupOtp.deleteOne({ email });

    const data = { user: { id: user.id } };
    const token = jwt.sign(data, JWT_SECRET);

    res.json({ success: true, token });
  } catch (error) {
    if (error.code === 11000) {
      if (error.keyPattern?.username || error.keyValue?.username) {
        return res.status(409).json({ success: false, error: 'That username is already taken. Choose another one.' });
      }
      return res.status(400).json({ success: false, error: "Email already exists" });
    }
    console.error("Signup error:", error);
    if (mongoose.connection.readyState !== 1 ||
        error.name === 'MongoServerSelectionError' ||
        error.name === 'MongoNetworkError') {
      return res.status(503).json({
        success: false,
        error: "Account creation is temporarily unavailable because the database connection failed. Please try again shortly.",
      });
    }
    res.status(500).json({ success: false, error: "Server error" });
  }
});

// Login API
app.post("/login", async (req, res) => {
  try {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!email || !password) {
      return res.status(400).json({ success: false, error: "Email and password are required" });
    }

    const user = await User.findOne({ email });

    if (!user || typeof user.password !== 'string' || !user.password) {
      return res.status(400).json({ success: false, error: 'Invalid email or password.' });
    }

    const hasPasswordHash = user.password.startsWith('$2');
    const passwordMatches = hasPasswordHash
      ? await bcrypt.compare(password, user.password)
      : password === user.password;
    if (!passwordMatches) {
      return res.status(400).json({ success: false, error: 'Invalid email or password.' });
    }

    if (!hasPasswordHash) {
      user.password = await bcrypt.hash(password, 12);
      await user.save();
    }

    const data = { user: { id: user.id } };
    const token = jwt.sign(data, JWT_SECRET);
    res.json({ success: true, token });
  } catch (error) {
    console.error("Login error:", error);
    res.status(500).json({ success: false, error: "Server error" });
  }
});

app.post('/auth/password-reset/request', async (req, res) => {
  const email = normalizeEmail(req.body?.email);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ success: false, error: 'Enter a valid email address.' });
  }

  const smtpHost = process.env.SMTP_HOST;
  const smtpUser = process.env.SMTP_USER;
  const smtpPass = process.env.SMTP_PASS;
  const smtpFrom = process.env.SMTP_FROM || smtpUser;
  const smtpPort = Number(process.env.SMTP_PORT || 587);
  const smtpSecure = process.env.SMTP_SECURE === 'true';
  if (!smtpHost || !smtpUser || !smtpPass || !smtpFrom ||
      !Number.isInteger(smtpPort) || smtpPort < 1 || smtpPort > 65535) {
    console.error('Password reset email delivery is not configured.');
    return res.status(503).json({
      success: false,
      error: 'Password reset is temporarily unavailable. Please try again later.',
    });
  }

  try {
    const user = await User.findOne({ email });
    if (!user) {
      return res.json({ success: true, message: PASSWORD_RESET_GENERIC_MESSAGE });
    }

    const now = new Date();
    const token = crypto.randomBytes(32).toString('hex');
    const tokenHash = hashPasswordResetToken(token);
    const resetRecord = await PasswordResetToken.findOneAndUpdate(
      {
        userId: user._id,
        $or: [
          { lastSentAt: { $lte: new Date(now.getTime() - 60_000) } },
          { lastSentAt: { $exists: false } },
        ],
      },
      {
        userId: user._id,
        tokenHash,
        expiresAt: new Date(now.getTime() + 15 * 60_000),
        lastSentAt: now,
      },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    );
    if (!resetRecord) {
      return res.json({ success: true, message: PASSWORD_RESET_GENERIC_MESSAGE });
    }

    const storefrontUrl = (FRONTEND_URL.split(',')[0] || '').trim().replace(/\/+$/, '');
    const resetUrl = `${storefrontUrl}/reset-password?token=${token}`;
    try {
      const transporter = nodemailer.createTransport({
        host: smtpHost,
        port: smtpPort,
        secure: smtpSecure,
        auth: { user: smtpUser, pass: smtpPass },
      });
      await transporter.sendMail({
        from: smtpFrom,
        to: email,
        subject: 'Reset your Matrix password',
        text: `Use this link to set a new password. It expires in 15 minutes: ${resetUrl}`,
        html: `<p>Use this link to set a new password. It expires in 15 minutes:</p><p><a href="${resetUrl}">Reset your password</a></p>`,
      });
    } catch (error) {
      await PasswordResetToken.deleteOne({ userId: user._id, tokenHash });
      console.error('Password reset email delivery failed:', error);
      return res.status(502).json({
        success: false,
        error: 'Could not send the password reset email. Please try again later.',
      });
    }

    return res.json({ success: true, message: PASSWORD_RESET_GENERIC_MESSAGE });
  } catch (error) {
    if (error.code === 11000) {
      return res.json({ success: true, message: PASSWORD_RESET_GENERIC_MESSAGE });
    }
    console.error('Password reset request failed:', error);
    return res.status(500).json({
      success: false,
      error: 'Could not request a password reset. Please try again later.',
    });
  }
});

app.post('/auth/password-reset/confirm', async (req, res) => {
  const token = typeof req.body?.token === 'string' ? req.body.token : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (!/^[a-f0-9]{64}$/i.test(token)) {
    return res.status(400).json({ success: false, error: 'This password reset link is invalid or expired.' });
  }
  if (password.length < 8 || Buffer.byteLength(password, 'utf8') > 72) {
    return res.status(400).json({ success: false, error: 'Use a password between 8 and 72 bytes.' });
  }

  try {
    const reset = await PasswordResetToken.findOneAndDelete({
      tokenHash: hashPasswordResetToken(token),
      expiresAt: { $gt: new Date() },
    });
    if (!reset) {
      return res.status(400).json({ success: false, error: 'This password reset link is invalid or expired.' });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const user = await User.findByIdAndUpdate(reset.userId, { password: passwordHash });
    if (!user) {
      return res.status(400).json({ success: false, error: 'This password reset link is invalid or expired.' });
    }
    return res.json({ success: true, message: 'Your password has been updated. You can now log in.' });
  } catch (error) {
    console.error('Password reset confirmation failed:', error);
    return res.status(500).json({
      success: false,
      error: 'Could not reset your password. Please try again.',
    });
  }
});

app.post('/auth/google', async (req, res) => {
  const googleClientId = process.env.GOOGLE_CLIENT_ID;
  const credential = typeof req.body?.credential === 'string' ? req.body.credential : '';
  if (!googleClientId) {
    return res.status(503).json({
      success: false,
      error: 'Google sign-in is not configured on this server.',
    });
  }
  if (!credential || credential.length > 10_000) {
    return res.status(400).json({ success: false, error: 'A valid Google credential is required.' });
  }

  let ticket;
  try {
    const googleClient = new OAuth2Client();
    ticket = await googleClient.verifyIdToken({
      idToken: credential,
      audience: googleClientId,
    });
  } catch (error) {
    console.error('Google credential verification failed:', error.message);
    return res.status(401).json({
      success: false,
      error: 'Google could not verify this credential. Confirm the storefront and API use the same Google OAuth client ID.',
    });
  }

  const profile = ticket.getPayload();
  const verifiedGoogleId = profile?.sub || '';
  const verifiedEmail = normalizeEmail(profile?.email);
  if (!verifiedGoogleId || !verifiedEmail || profile.email_verified !== true) {
    return res.status(401).json({ success: false, error: 'Google could not verify this account.' });
  }

  try {
    let user = await User.findOne({ googleId: verifiedGoogleId });
    if (user && normalizeEmail(user.email) !== verifiedEmail) {
      await User.updateOne(
        { _id: user._id, googleId: verifiedGoogleId },
        { $unset: { googleId: 1 } },
      );
      user = null;
    }
    if (!user) {
      user = await User.findOne({ email: verifiedEmail });
      if (user?.googleId && user.googleId !== verifiedGoogleId) {
        return res.status(409).json({
          success: false,
          error: 'This email is already linked to a different Google account.',
        });
      }
    }

    const isNewUser = !user;
    if (!user) {
      const cart = {};
      for (let productId = 0; productId < 300; productId++) {
        cart[productId] = 0;
      }
      user = new User({
        name: typeof profile.name === 'string' && profile.name.trim()
          ? profile.name.trim().slice(0, 80)
          : verifiedEmail.split('@')[0],
        email: verifiedEmail,
        googleId: verifiedGoogleId,
        password: null,
        cartData: cart,
      });
      await saveGoogleUser(user, verifiedEmail);
    } else if (!user.googleId || !user.username) {
      user.googleId = verifiedGoogleId;
      await saveGoogleUser(user, verifiedEmail);
    }

    const token = jwt.sign({ user: { id: user.id } }, JWT_SECRET);
    return res.json({ success: true, token, isNewUser });
  } catch (error) {
    if (error.code === 11000) {
      try {
        let user = await User.findOne({ googleId: verifiedGoogleId });
        if (user && normalizeEmail(user.email) !== verifiedEmail) {
          await User.updateOne(
            { _id: user._id, googleId: verifiedGoogleId },
            { $unset: { googleId: 1 } },
          );
          user = null;
        }
        if (!user && verifiedEmail) {
          user = await User.findOne({ email: verifiedEmail });
        }
        if (user && (!user.googleId || user.googleId === verifiedGoogleId)) {
          if (!user.googleId || !user.username) {
            user.googleId = verifiedGoogleId;
            await saveGoogleUser(user, verifiedEmail);
          }
          const token = jwt.sign({ user: { id: user.id } }, JWT_SECRET);
          return res.json({ success: true, token, isNewUser: false });
        }
        if (user?.googleId && user.googleId !== verifiedGoogleId) {
          return res.status(409).json({
            success: false,
            error: 'This email is already linked to a different Google account.',
          });
        }
      } catch (lookupError) {
        console.error('Google sign-in account lookup failed:', lookupError);
        return res.status(500).json({
          success: false,
          error: 'Could not complete Google sign-in. Please try again.',
        });
      }
    }
    console.error('Google sign-in error:', error);
    return res.status(500).json({
      success: false,
      error: 'Could not complete Google sign-in. Please try again.',
    });
  }
});

// New collections API
app.get('/newcollections', async (req, res) => {
  try {
    const newcollection = await Product.find({ available: { $ne: false } })
      .select('-vendorId -vendorCost -expiryDate')
      .sort({ date: -1 })
      .limit(8);
    console.log(" NewCollection fetched");
    res.json(newcollection);
  } catch (error) {
    console.error(" Error fetching new collection:", error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// Return products across all categories for the storefront's featured section.
app.get('/popularinwomen', async (req, res) => {
  try {
    const products = await Product.find({ available: { $ne: false } })
      .select('-vendorId -vendorCost -expiryDate')
      .sort({ date: -1 })
      .limit(4);
    res.json(products);
  } catch (error) {
    console.error("Error fetching featured products:", error);
    res.status(500).json({ success: false, message: error.message });
  }
})

// Middleware
const fetchUser = async (req, res, next) => {
  const token = req.header('auth-token');
  if (!token) {
    return res.status(401).send({ errors: "Please authenticate using a valid token" });
  }
  try {
    const data = jwt.verify(token, JWT_SECRET);
    req.user = data.user;
    next();
  } catch (error) {
    res.status(401).send({ errors: "Please authenticate using a valid token" });
  }
};

app.get('/profile', fetchUser, async (req, res) => {
  try {
    const user = await User.findById(req.user.id)
      .select('name username email date nameLastChangedAt usernameLastChangedAt emailLastChangedAt')
      .lean();
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }
    const now = Date.now();
    res.json({
      success: true,
      profile: {
        name: user.name,
        username: user.username || '',
        email: user.email,
        createdAt: user.date,
        nameChangeAvailableAt: user.nameLastChangedAt
          ? new Date(user.nameLastChangedAt.getTime() + PROFILE_NAME_EDIT_INTERVAL_MS)
          : null,
        usernameChangeAvailableAt: user.usernameLastChangedAt
          ? new Date(user.usernameLastChangedAt.getTime() + PROFILE_EDIT_INTERVAL_MS)
          : null,
        emailChangeAvailableAt: user.emailLastChangedAt
          ? new Date(user.emailLastChangedAt.getTime() + PROFILE_EDIT_INTERVAL_MS)
          : null,
        nameChangeAllowed: !user.nameLastChangedAt ||
          user.nameLastChangedAt.getTime() + PROFILE_NAME_EDIT_INTERVAL_MS <= now,
        usernameChangeAllowed: !user.usernameLastChangedAt ||
          user.usernameLastChangedAt.getTime() + PROFILE_EDIT_INTERVAL_MS <= now,
        emailChangeAllowed: !user.emailLastChangedAt ||
          user.emailLastChangedAt.getTime() + PROFILE_EDIT_INTERVAL_MS <= now,
      },
    });
  } catch (error) {
    console.error('Error fetching customer profile:', error);
    res.status(500).json({ success: false, message: 'Could not load your profile' });
  }
});

app.post('/profile/email-otp', fetchUser, async (req, res) => {
  const email = normalizeEmail(req.body?.email);
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ success: false, message: 'Enter a valid email address' });
  }

  const smtpHost = process.env.SMTP_HOST;
  const smtpUser = process.env.SMTP_USER;
  const smtpPass = process.env.SMTP_PASS;
  const smtpFrom = process.env.SMTP_FROM || smtpUser;
  const smtpPort = Number(process.env.SMTP_PORT || 587);
  const smtpSecure = process.env.SMTP_SECURE === 'true';
  if (!smtpHost || !smtpUser || !smtpPass || !smtpFrom ||
      !Number.isInteger(smtpPort) || smtpPort < 1 || smtpPort > 65535) {
    return res.status(503).json({
      success: false,
      message: 'Email delivery is not configured. Please contact the store administrator.',
    });
  }

  try {
    const user = await User.findById(req.user.id).select('email emailLastChangedAt');
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }
    if (email === user.email) {
      return res.status(400).json({ success: false, message: 'Enter a new email address' });
    }
    if (user.emailLastChangedAt &&
        user.emailLastChangedAt.getTime() + PROFILE_EDIT_INTERVAL_MS > Date.now()) {
      return res.status(429).json({
        success: false,
        message: `You can change your email again on ${new Date(
          user.emailLastChangedAt.getTime() + PROFILE_EDIT_INTERVAL_MS,
        ).toLocaleDateString()}.`,
      });
    }
    if (await User.exists({ email })) {
      return res.status(409).json({ success: false, message: 'That email address is already in use' });
    }

    const now = new Date();
    const currentOtp = await ProfileEmailOtp.findOne({ userId: user._id });
    if (currentOtp && currentOtp.lastSentAt.getTime() > now.getTime() - 60_000) {
      return res.status(429).json({
        success: false,
        message: 'Please wait one minute before requesting another verification code.',
      });
    }

    const otp = crypto.randomInt(0, 1_000_000).toString().padStart(6, '0');
    const codeHash = hashProfileEmailOtp(user._id, email, otp);
    await ProfileEmailOtp.findOneAndUpdate(
      { userId: user._id },
      {
        userId: user._id,
        email,
        codeHash,
        expiresAt: new Date(now.getTime() + 10 * 60_000),
        lastSentAt: now,
        attempts: 0,
      },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    );

    try {
      const transporter = nodemailer.createTransport({
        host: smtpHost,
        port: smtpPort,
        secure: smtpSecure,
        auth: { user: smtpUser, pass: smtpPass },
      });
      await transporter.sendMail({
        from: smtpFrom,
        to: email,
        subject: 'Your Matrix email change verification code',
        text: `Your email change verification code is ${otp}. It expires in 10 minutes.`,
        html: `<p>Your email change verification code is <strong>${otp}</strong>.</p><p>It expires in 10 minutes.</p>`,
      });
    } catch (error) {
      await ProfileEmailOtp.deleteOne({ userId: user._id, codeHash });
      console.error('Profile email verification delivery failed:', error.message);
      return res.status(502).json({
        success: false,
        message: 'Could not send the verification email. Please try again later.',
      });
    }

    return res.json({ success: true, message: 'A verification code was sent to your new email address.' });
  } catch (error) {
    console.error('Profile email verification request failed:', error);
    return res.status(500).json({ success: false, message: 'Could not send a verification code.' });
  }
});

app.put('/profile', fetchUser, async (req, res) => {
  try {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const usernameProvided = req.body?.username !== undefined;
    const username = typeof req.body?.username === 'string'
      ? req.body.username.trim().toLowerCase()
      : '';
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    if (!name || name.length > 80 ||
        (usernameProvided && !/^[a-z0-9._]{3,30}$/.test(username)) ||
        email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({
        success: false,
        message: 'Enter a valid name, username (3–30 letters, numbers, dots, or underscores), and email address',
      });
    }

    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }
    const nameChanged = name !== user.name;
    const nextUsername = usernameProvided ? username : (user.username || '');
    const usernameChanged = usernameProvided && nextUsername !== (user.username || '');
    const emailChanged = email !== user.email;
    const now = new Date();
    const nameAvailableAt = user.nameLastChangedAt
      ? new Date(user.nameLastChangedAt.getTime() + PROFILE_NAME_EDIT_INTERVAL_MS)
      : null;
    const usernameAvailableAt = user.usernameLastChangedAt
      ? new Date(user.usernameLastChangedAt.getTime() + PROFILE_EDIT_INTERVAL_MS)
      : null;
    const emailAvailableAt = user.emailLastChangedAt
      ? new Date(user.emailLastChangedAt.getTime() + PROFILE_EDIT_INTERVAL_MS)
      : null;

    if (nameChanged && nameAvailableAt && nameAvailableAt > now) {
      return res.status(429).json({
        success: false,
        message: `You can change your name again on ${nameAvailableAt.toLocaleDateString()}.`,
      });
    }
    if (usernameChanged && usernameAvailableAt && usernameAvailableAt > now) {
      return res.status(429).json({
        success: false,
        message: `You can change your username again on ${usernameAvailableAt.toLocaleDateString()}.`,
      });
    }
    if (emailChanged && emailAvailableAt && emailAvailableAt > now) {
      return res.status(429).json({
        success: false,
        message: `You can change your email again on ${emailAvailableAt.toLocaleDateString()}.`,
      });
    }
    if (usernameChanged && await User.exists({ username: nextUsername, _id: { $ne: user._id } })) {
      return res.status(409).json({ success: false, message: 'That username is already taken. Choose another one.' });
    }
    if (emailChanged && await User.exists({ email, _id: { $ne: user._id } })) {
      return res.status(409).json({ success: false, message: 'That email address is already in use' });
    }

    let emailVerification;
    if (emailChanged) {
      const otp = req.body?.otp;
      if (typeof otp !== 'string' || !/^\d{6}$/.test(otp)) {
        return res.status(400).json({
          success: false,
          message: 'Verify your new email address before saving the change.',
        });
      }

      emailVerification = await ProfileEmailOtp.findOne({ userId: user._id, email });
      if (!emailVerification || emailVerification.expiresAt <= now ||
          emailVerification.attempts >= 5) {
        if (emailVerification) {
          await ProfileEmailOtp.deleteOne({ _id: emailVerification._id });
        }
        return res.status(400).json({
          success: false,
          message: 'The verification code is invalid or expired. Request a new code and try again.',
        });
      }

      const expectedHash = Buffer.from(emailVerification.codeHash, 'hex');
      const suppliedHash = Buffer.from(hashProfileEmailOtp(user._id, email, otp), 'hex');
      if (expectedHash.length !== suppliedHash.length ||
          !crypto.timingSafeEqual(expectedHash, suppliedHash)) {
        if (emailVerification.attempts >= 4) {
          await ProfileEmailOtp.deleteOne({ _id: emailVerification._id });
        } else {
          await ProfileEmailOtp.updateOne(
            { _id: emailVerification._id },
            { $inc: { attempts: 1 } },
          );
        }
        return res.status(400).json({
          success: false,
          message: 'The verification code is invalid or expired. Request a new code and try again.',
        });
      }
    }

    const conditions = [{ _id: user._id }];
    const updates = {};
    if (nameChanged) {
      conditions.push({ name: user.name });
      conditions.push({
        $or: [
          { nameLastChangedAt: { $exists: false } },
          { nameLastChangedAt: null },
          { nameLastChangedAt: { $lte: new Date(now.getTime() - PROFILE_NAME_EDIT_INTERVAL_MS) } },
        ],
      });
      updates.name = name;
      updates.nameLastChangedAt = now;
    }
    if (usernameChanged) {
      conditions.push(user.username
        ? { username: user.username }
        : { $or: [{ username: { $exists: false } }, { username: null }] });
      conditions.push({
        $or: [
          { usernameLastChangedAt: { $exists: false } },
          { usernameLastChangedAt: null },
          { usernameLastChangedAt: { $lte: new Date(now.getTime() - PROFILE_EDIT_INTERVAL_MS) } },
        ],
      });
      updates.username = nextUsername;
      updates.usernameLastChangedAt = now;
    }
    if (emailChanged) {
      conditions.push({ email: user.email });
      conditions.push({
        $or: [
          { emailLastChangedAt: { $exists: false } },
          { emailLastChangedAt: null },
          { emailLastChangedAt: { $lte: new Date(now.getTime() - PROFILE_EDIT_INTERVAL_MS) } },
        ],
      });
      updates.email = email;
      updates.emailLastChangedAt = now;
    }

    const updatedUser = Object.keys(updates).length
      ? await User.findOneAndUpdate(
        { $and: conditions },
        {
          $set: updates,
          ...(emailChanged ? { $unset: { googleId: 1 } } : {}),
        },
        { new: true, runValidators: true },
      )
      : user;
    if (!updatedUser) {
      return res.status(429).json({
        success: false,
        message: 'Your profile was updated recently. Refresh the page and try again later.',
      });
    }
    if (emailVerification) {
      await ProfileEmailOtp.deleteOne({
        _id: emailVerification._id,
        codeHash: emailVerification.codeHash,
      });
    }

    res.json({
      success: true,
      profile: {
        name: updatedUser.name,
        username: updatedUser.username || '',
        email: updatedUser.email,
        createdAt: updatedUser.date,
        nameChangeAvailableAt: updatedUser.nameLastChangedAt
          ? new Date(updatedUser.nameLastChangedAt.getTime() + PROFILE_NAME_EDIT_INTERVAL_MS)
          : null,
        usernameChangeAvailableAt: updatedUser.usernameLastChangedAt
          ? new Date(updatedUser.usernameLastChangedAt.getTime() + PROFILE_EDIT_INTERVAL_MS)
          : null,
        emailChangeAvailableAt: updatedUser.emailLastChangedAt
          ? new Date(updatedUser.emailLastChangedAt.getTime() + PROFILE_EDIT_INTERVAL_MS)
          : null,
        nameChangeAllowed: !updatedUser.nameLastChangedAt ||
          updatedUser.nameLastChangedAt.getTime() + PROFILE_NAME_EDIT_INTERVAL_MS <= now.getTime(),
        usernameChangeAllowed: !updatedUser.usernameLastChangedAt ||
          updatedUser.usernameLastChangedAt.getTime() + PROFILE_EDIT_INTERVAL_MS <= now.getTime(),
        emailChangeAllowed: !updatedUser.emailLastChangedAt ||
          updatedUser.emailLastChangedAt.getTime() + PROFILE_EDIT_INTERVAL_MS <= now.getTime(),
      },
    });
  } catch (error) {
    if (error.code === 11000) {
      if (error.keyPattern?.username || error.keyValue?.username) {
        return res.status(409).json({ success: false, message: 'That username is already taken. Choose another one.' });
      }
      return res.status(409).json({ success: false, message: 'That email address is already in use' });
    }
    console.error('Error updating customer profile:', error);
    res.status(500).json({ success: false, message: 'Could not update your profile' });
  }
});

app.get('/product-reviews', async (req, res) => {
  try {
    const productId = Number(req.query.productId);
    if (!Number.isInteger(productId) || productId < 1) {
      return res.status(400).json({ success: false, message: 'A valid product ID is required' });
    }

    const product = await Product.findOne({ id: productId }).select('reviews').lean();
    if (!product) {
      return res.status(404).json({ success: false, message: 'Product not found' });
    }

    let customerId = '';
    const token = req.header('auth-token');
    if (token) {
      try {
        customerId = jwt.verify(token, JWT_SECRET).user?.id || '';
      } catch {
        customerId = '';
      }
    }

    const reviews = (product.reviews || []).map((review) => ({
      customerName: review.customerName,
      rating: review.rating,
      comment: review.comment,
      createdAt: review.createdAt,
    }));
    const userReview = (product.reviews || []).find((review) =>
      String(review.customerId) === String(customerId)
    );
    const reviewsCount = reviews.length;
    const averageRating = reviewsCount
      ? reviews.reduce((total, review) => total + Number(review.rating || 0), 0) / reviewsCount
      : 0;

    res.json({
      success: true,
      reviews,
      reviewsCount,
      averageRating,
      userReview: userReview ? {
        rating: userReview.rating,
        comment: userReview.comment,
      } : null,
    });
  } catch (error) {
    console.error('Error fetching product reviews:', error);
    res.status(500).json({ success: false, message: 'Could not load product reviews' });
  }
});

app.post('/product-reviews', fetchUser, async (req, res) => {
  try {
    const productId = Number(req.body?.productId);
    const rating = Number(req.body?.rating);
    const comment = typeof req.body?.comment === 'string' ? req.body.comment.trim() : '';
    if (!Number.isInteger(productId) || productId < 1 ||
        !Number.isInteger(rating) || rating < 1 || rating > 5 ||
        comment.length < 5 || comment.length > 1000) {
      return res.status(400).json({
        success: false,
        message: 'Choose a 1–5 star rating and write a review between 5 and 1000 characters',
      });
    }

    const [product, user] = await Promise.all([
      Product.findOne({ id: productId }),
      User.findById(req.user.id).select('name'),
    ]);
    if (!product) {
      return res.status(404).json({ success: false, message: 'Product not found' });
    }
    if (!user) {
      return res.status(401).json({ success: false, message: 'Please sign in again to write a review' });
    }

    const existingReview = product.reviews.find((review) =>
      String(review.customerId) === String(user._id)
    );
    if (existingReview) {
      existingReview.customerName = user.name.slice(0, 80);
      existingReview.rating = rating;
      existingReview.comment = comment;
      existingReview.createdAt = new Date();
    } else {
      product.reviews.push({
        customerId: user._id,
        customerName: user.name.slice(0, 80),
        rating,
        comment,
      });
    }

    await product.save();
    const reviews = product.reviews.map((review) => ({
      customerName: review.customerName,
      rating: review.rating,
      comment: review.comment,
      createdAt: review.createdAt,
    }));
    const reviewsCount = reviews.length;
    const averageRating = reviews.reduce((total, review) => total + review.rating, 0) / reviewsCount;
    const userReview = product.reviews.find((review) => String(review.customerId) === String(user._id));

    res.json({
      success: true,
      reviews,
      reviewsCount,
      averageRating,
      userReview: { rating: userReview.rating, comment: userReview.comment },
    });
  } catch (error) {
    console.error('Error saving product review:', error);
    res.status(500).json({ success: false, message: 'Could not save your review' });
  }
});

app.post('/mergecart', fetchUser, async (req, res) => {
  try {
    const guestCart = req.body.cartItems;
    if (!guestCart || typeof guestCart !== 'object' || Array.isArray(guestCart)) {
      return res.status(400).json({ success: false, message: 'Cart items must be an object' });
    }

    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    const cart = { ...(user.cartData || {}) };

    for (const [cartKey, quantity] of Object.entries(guestCart)) {
      if (!parseCartKey(cartKey) || !Number.isInteger(quantity) || quantity < 1 || quantity > 100) {
        return res.status(400).json({ success: false, message: 'Cart contains an invalid item or quantity' });
      }

      cart[cartKey] = (Number(cart[cartKey]) || 0) + quantity;
    }

    user.cartData = cart;
    await user.save();

    res.json({ success: true, cart });
  } catch (error) {
    console.error('Error merging cart:', error);
    res.status(500).json({ success: false, message: 'Could not sync your cart' });
  }
});

// API to get user orders
app.get("/myorders", fetchUser, async (req, res) => {
  try {
    const orders = await Order.find({
      userId: req.user.id
    }).sort({ date: -1 });

    res.json({ success: true, orders });
  } catch (err) {
    console.error(" Error fetching orders:", err);
    res.status(500).json({ success: false, message: "Server error" });
  }
});

// Order cancel
app.put('/cancelorder/:id', fetchUser, async (req, res) => {
  try {
    const order = await cancelOrderWithRefund(req.params.id, req.user.id);
    res.json({ success: true, message: 'Order cancelled successfully', order });
  } catch (error) {
    console.error(' Error cancelling order:', error);
    res.status(error.status || 500).json({
      success: false,
      message: error.status ? error.message : 'Order cancellation failed',
    });
  }
});

// Add to cart API with optional product variants.
app.post('/addtocart', fetchUser, async (req, res) => {
  try {
    const { itemId, quantity = 1 } = req.body;
    const option = req.body.variant ?? req.body.size ?? 'M';

    if (!Number.isInteger(Number(itemId)) || Number(itemId) < 1 ||
        typeof option !== 'string' || !option.trim() || option.length > 80 ||
        !Number.isInteger(quantity) || quantity < 1 || quantity > 100) {
      return res.status(400).json({ success: false, message: 'Invalid product, option, or quantity' });
    }

    const product = await Product.findOne({ id: itemId });
    if (!product || product.available === false) {
      return res.status(404).json({ success: false, message: "Product not found" });
    }
    const category = await Category.findOne({ slug: product.category }).select('purchaseMode').lean();
    if (category?.purchaseMode === 'inquiry') {
      return res.status(409).json({ success: false, message: 'This product requires an inquiry before purchase' });
    }

    let userData = await User.findOne({ _id: req.user.id });
    if (!userData) {
      return res.status(404).json({ success: false, message: "User not found" });
    }

    const cartKey = encodeCartKey(Number(itemId), option);
    const newQuantity = (Number(userData.cartData?.[cartKey]) || 0) + quantity;
    const variant = product.variants?.find((entry) => entry.label === option);
    const size = product.sizes?.find((entry) =>
      (typeof entry === 'string' ? entry : entry.size) === option
    );
    const stock = variant
      ? variant.stock
      : size
        ? (typeof size === 'string' ? undefined : size.stock)
        : !product.variants?.length && !product.sizes?.length && option === 'default'
          ? product.stock
          : undefined;
    const optionExists = Boolean(variant || size) ||
      (!product.variants?.length && !product.sizes?.length && option === 'default');
    if (!optionExists) {
      return res.status(400).json({ success: false, message: 'That product option is not available' });
    }
    if (Number.isFinite(stock) && newQuantity > stock) {
      return res.status(409).json({
        success: false,
        message: stock > 0 ? `Only ${stock} available for ${option}` : `${option} is out of stock`,
      });
    }

    userData.cartData = { ...(userData.cartData || {}), [cartKey]: newQuantity };
    await userData.save();

    res.json({ 
      success: true, 
      message: "Added to cart",
      cartKey: cartKey,
      quantity: newQuantity
    });

  } catch (error) {
    console.error(" Error adding to cart:", error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// Remove an item and all of its quantity from the cart.
app.post('/removefromcart', fetchUser, async (req, res) => {
  try {
    const { itemId } = req.body;
    const option = req.body.variant ?? req.body.size ?? 'M';
    if (!Number.isInteger(Number(itemId)) || Number(itemId) < 1 ||
        typeof option !== 'string' || !option.trim() || option.length > 80) {
      return res.status(400).json({ success: false, message: 'Invalid product or option' });
    }

    const cartKey = encodeCartKey(Number(itemId), option);
    let userData = await User.findOne({ _id: req.user.id });
    if (!userData) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    if (userData.cartData && Object.hasOwn(userData.cartData, cartKey)) {
      userData.cartData = removeCartItem(userData.cartData, cartKey);
      await userData.save();
    }

    res.json({ success: true, message: "Item removed from cart" });
  } catch (error) {
    console.error(" Error removing from cart:", error);
    res.status(500).json({ success: false, message: error.message });
  }
});

app.post('/decreasecart', fetchUser, async (req, res) => {
  try {
    const { itemId } = req.body;
    const option = req.body.variant ?? req.body.size ?? 'M';
    if (!Number.isInteger(Number(itemId)) || Number(itemId) < 1 ||
        typeof option !== 'string' || !option.trim() || option.length > 80) {
      return res.status(400).json({ success: false, message: 'Invalid product or option' });
    }

    const cartKey = encodeCartKey(Number(itemId), option);
    const userData = await User.findById(req.user.id);
    if (!userData) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    if (userData.cartData && typeof userData.cartData[cartKey] === 'number') {
      userData.cartData = decreaseCartItem(userData.cartData, cartKey);
      await userData.save();
    }

    res.json({ success: true, message: 'Cart quantity updated' });
  } catch (error) {
    console.error('Error decreasing cart quantity:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// Get cart data API
app.post('/getcart', fetchUser, async (req, res) => {
  try {
    let userData = await User.findOne({ _id: req.user.id });
    if (!userData) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    if (!userData.cartData) {
      userData.cartData = {};
    }

    res.json(userData.cartData);
  } catch (error) {
    console.error(" Error getting cart:", error);
    res.status(500).json({ success: false, message: error.message });
  }
});

app.post('/clearcart', fetchUser, async (req, res) => {
  try {
    await User.findByIdAndUpdate(req.user.id, { cartData: {} }, { new: true });
    res.json({ success: true, message: 'Cart cleared successfully' });
  } catch (error) {
    console.error(" Error clearing cart:", error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// Place Order API for COD
app.post("/placeorder", fetchUser, async (req, res) => {
  try {
    const userId = req.user.id;
    const { name, phone, address, city, paymentMethod } = req.body;

    if (!name?.trim() || !phone?.trim() || !address?.trim() || !city?.trim() || paymentMethod !== 'cod') {
      return res.status(400).json({
        success: false,
        message: "Valid customer details are required for cash-on-delivery orders",
      });
    }

    const newOrder = await withOrderTransaction(async (session) => {
      const user = await User.findById(userId).session(session);
      if (!user) {
        throw orderError('User not found', 404);
      }

      const pricing = await getPricedOrderSnapshot(user.cartData, session);
      const order = new Order({
        userId,
        name: name.trim(),
        phone: phone.trim(),
        address: address.trim(),
        city: city.trim(),
        paymentMethod: 'cod',
        products: pricing.products,
        subtotal: pricing.subtotal,
        productDiscount: pricing.productDiscount,
        discountedSubtotal: pricing.discountedSubtotal,
        orderDiscountPercent: pricing.orderDiscountPercent,
        orderDiscountAmount: pricing.orderDiscountAmount,
        shippingFee: pricing.shippingFee,
        totalPrice: pricing.totalPrice,
        status: "Confirmed",
      });

      const allocations = await reserveOrderInventory(pricing.products, Product, session);
      order.inventoryAllocations = allocations;
      order.inventoryStatus = allocations.length ? 'reserved' : 'not_reserved';
      await order.save({ session });

      const cartUpdate = await User.updateOne(
        { _id: userId },
        { $set: { cartData: removePurchasedCartItems(user.cartData, pricing.products) } },
        { session }
      );
      if (cartUpdate.matchedCount !== 1) {
        throw orderError('Could not update the cart after placing the order', 409);
      }

      return order;
    });

    console.log("Order placed successfully:", newOrder._id);
    await notifyOwnerOfNewOrder(newOrder);

    res.json({
      success: true,
      message: "COD order placed successfully",
      orderId: newOrder._id,
    });
  } catch (error) {
    console.error(" Error placing order:", error);
    res.status(error.status || 500).json({
      success: false,
      message: error.status ? error.message : "Internal Server Error",
    });
  }
});

// Stripe Integration
const Stripe = require("stripe");
const stripe = process.env.STRIPE_SECRET_KEY
  ? new Stripe(process.env.STRIPE_SECRET_KEY)
  : null;

const getOrderPaymentIntentId = async (order) => {
  if (order.stripePaymentIntentId) return order.stripePaymentIntentId;
  if (!order.stripeSessionId || !stripe) return null;

  const session = await stripe.checkout.sessions.retrieve(order.stripeSessionId);
  return typeof session.payment_intent === 'string'
    ? session.payment_intent
    : session.payment_intent?.id || null;
};

const refundStripePaymentIntent = async (paymentIntentId, idempotencyKey) => {
  if (!stripe) {
    throw orderError('Stripe is not configured to refund this payment', 503);
  }

  const paymentIntent = await stripe.paymentIntents.retrieve(paymentIntentId, {
    expand: ['latest_charge'],
  });
  if (paymentIntent.status !== 'succeeded') {
    throw orderError('The Stripe payment is not in a refundable state', 409);
  }

  const charge = typeof paymentIntent.latest_charge === 'object'
    ? paymentIntent.latest_charge
    : null;
  const alreadyRefunded = Number(charge?.amount_refunded) || 0;
  const amountReceived = Number(paymentIntent.amount_received);
  if (!Number.isFinite(amountReceived)) {
    throw orderError('Stripe did not provide a refundable payment amount', 409);
  }
  const refundableAmount = amountReceived - alreadyRefunded;
  if (refundableAmount <= 0) return;

  await stripe.refunds.create(
    { payment_intent: paymentIntentId, amount: refundableAmount },
    { idempotencyKey }
  );
};

const refundOrderPayment = async (order) => {
  if (!stripe) {
    throw orderError('Stripe is not configured to refund this payment', 503);
  }
  const paymentIntentId = await getOrderPaymentIntentId(order);
  if (!paymentIntentId) {
    throw orderError('The Stripe payment reference is missing; contact support before cancelling this order', 409);
  }
  await refundStripePaymentIntent(paymentIntentId, `cancel-order-${order._id}`);
};

const refundFailedOrderPayment = async ({ paymentIntentId, userId, orderId }) => {
  const query = orderId ? { _id: orderId, userId } : { stripePaymentIntentId: paymentIntentId, userId };
  let order = await Order.findOne(query);
  if (order?.stripePaymentIntentId && order.stripePaymentIntentId !== paymentIntentId) {
    throw orderError('Payment reference does not match the saved order', 409);
  }

  if (order?.status === 'Confirmed') {
    return { order, alreadyConfirmed: true };
  }

  if (order?.status === 'Payment Pending') {
    order = await Order.findOneAndUpdate(
      { ...query, status: 'Payment Pending' },
      { $set: { status: 'Refund Pending', cancellationPending: true } },
      { new: true }
    ) || await Order.findOne(query);
  }

  if (order && !['Refund Pending', 'Cancelled'].includes(order.status)) {
    if (order.status === 'Confirmed') return { order, alreadyConfirmed: true };
    throw orderError('The order changed while its payment refund was being prepared', 409);
  }

  await refundStripePaymentIntent(paymentIntentId, `failed-order-${paymentIntentId}`);
  if (order?.status === 'Refund Pending') {
    await Order.updateOne(
      { _id: order._id, status: 'Refund Pending' },
      { $set: { status: 'Cancelled', cancellationPending: false } }
    );
  }

  return { order, alreadyConfirmed: false };
};

const cancelOrderWithRefund = async (orderId, userId) => {
  if (!mongoose.isValidObjectId(orderId)) {
    throw orderError('A valid order ID is required', 400);
  }

  const query = { _id: orderId };
  if (userId) query.userId = userId;
  let order = await Order.findOne(query);
  if (!order) {
    throw orderError('Order not found', 404);
  }
  if (order.status === 'Cancelled') return order;
  if (!['Pending', 'Confirmed'].includes(order.status)) {
    throw orderError('Order cannot be cancelled now', 409);
  }

  if (!order.cancellationPending) {
    const claimFilter = {
      ...query,
      status: order.status,
      cancellationPending: { $ne: true },
    };
    const claimedOrder = await Order.findOneAndUpdate(
      claimFilter,
      { $set: { cancellationPending: true } },
      { new: true }
    );
    if (claimedOrder) {
      order = claimedOrder;
    } else {
      order = await Order.findOne(query);
      if (!order) throw orderError('Order not found', 404);
      if (order.status === 'Cancelled') return order;
      if (!order.cancellationPending || !['Pending', 'Confirmed'].includes(order.status)) {
        throw orderError('Order status changed while cancellation was being requested', 409);
      }
    }
  }

  if (['card', 'Stripe'].includes(order.paymentMethod)) {
    await refundOrderPayment(order);
  }

  return withOrderTransaction(async (session) => {
    const currentOrder = await Order.findById(order._id).session(session);
    if (!currentOrder) {
      throw orderError('Order not found', 404);
    }
    if (currentOrder.status === 'Cancelled') return currentOrder;
    if (!currentOrder.cancellationPending ||
        !['Pending', 'Confirmed'].includes(currentOrder.status)) {
      throw orderError('Order status changed while cancellation was being processed', 409);
    }

    await releaseOrderInventory(currentOrder.inventoryAllocations, Product, session);
    currentOrder.status = 'Cancelled';
    currentOrder.inventoryStatus = currentOrder.inventoryStatus === 'reserved'
      ? 'released'
      : currentOrder.inventoryStatus;
    currentOrder.cancellationPending = false;
    await currentOrder.save({ session });
    return currentOrder;
  });
};

// Create Payment Intent for on-page payment
app.post("/create-payment-intent", fetchUser, async (req, res) => {
  try {
    if (!stripe) {
      return res.status(503).json({
        success: false,
        message: 'Card payments are not configured on this server',
      });
    }

    const userId = req.user.id;
    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ success: false, message: "User not found" });
    }

    const pricing = await getPricedOrderSnapshot(user.cartData);
    const amountInMinorUnits = Math.round(pricing.totalPrice * 100);
    if (amountInMinorUnits < 50) {
      return res.status(400).json({ success: false, message: "Order total is below the card-payment minimum" });
    }

    const { name, phone, address, city } = req.body.orderData || {};
    if (!name?.trim() || !phone?.trim() || !address?.trim() || !city?.trim()) {
      return res.status(400).json({ success: false, message: "Valid customer details are required" });
    }

    const pendingOrder = new Order({
      userId,
      name: name.trim(),
      phone: phone.trim(),
      address: address.trim(),
      city: city.trim(),
      paymentMethod: 'card',
      products: pricing.products,
      subtotal: pricing.subtotal,
      productDiscount: pricing.productDiscount,
      discountedSubtotal: pricing.discountedSubtotal,
      orderDiscountPercent: pricing.orderDiscountPercent,
      orderDiscountAmount: pricing.orderDiscountAmount,
      shippingFee: pricing.shippingFee,
      totalPrice: pricing.totalPrice,
      status: 'Payment Pending',
    });
    await pendingOrder.save();

    let paymentIntent;
    try {
      paymentIntent = await stripe.paymentIntents.create({
        amount: amountInMinorUnits,
        currency: 'pkr',
        automatic_payment_methods: {
          enabled: true,
        },
        metadata: {
          userId,
          orderId: pendingOrder._id.toString(),
          customerName: name.trim(),
          customerPhone: phone.trim(),
        },
      });

      pendingOrder.stripePaymentIntentId = paymentIntent.id;
      await pendingOrder.save();
    } catch (error) {
      if (paymentIntent) {
        try {
          await stripe.paymentIntents.cancel(paymentIntent.id);
        } catch (cancelError) {
          console.error('Could not cancel an unlinked payment intent:', cancelError);
        }
      }
      pendingOrder.status = 'Cancelled';
      await pendingOrder.save();
      throw error;
    }

    console.log("💰 Payment intent created:", paymentIntent.id);

    res.json({
      success: true,
      clientSecret: paymentIntent.client_secret,
      paymentIntentId: paymentIntent.id
    });

  } catch (error) {
    console.error(" Payment intent error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to create payment intent",
      error: error.message
    });
  }
});

// Confirm Payment and Create Order
app.post("/confirm-payment", fetchUser, async (req, res) => {
  let succeededPaymentIntentId;
  let paymentOrderId;
  let orderPersisted = false;

  try {
    if (!stripe) {
      return res.status(503).json({
        success: false,
        message: 'Card payments are not configured on this server',
      });
    }

    const { paymentIntentId } = req.body;
    const userId = req.user.id;
    if (typeof paymentIntentId !== 'string' || !paymentIntentId) {
      return res.status(400).json({ success: false, message: 'A valid payment reference is required' });
    }

    const existingOrder = await Order.findOne({ stripePaymentIntentId: paymentIntentId, userId });
    if (existingOrder?.status === 'Confirmed') {
      return res.json({
        success: true,
        message: 'Payment was already confirmed',
        orderId: existingOrder._id,
        order: existingOrder,
      });
    }

    const paymentIntent = await stripe.paymentIntents.retrieve(paymentIntentId);

    if (paymentIntent.status !== 'succeeded') {
      return res.status(400).json({
        success: false,
        message: "Payment not completed"
      });
    }

    if (paymentIntent.metadata.userId !== userId) {
      return res.status(403).json({ success: false, message: 'Payment does not belong to this account' });
    }

    succeededPaymentIntentId = paymentIntentId;
    paymentOrderId = paymentIntent.metadata.orderId;
    if (!mongoose.isValidObjectId(paymentIntent.metadata.orderId)) {
      throw orderError('Payment is not linked to a valid order', 409);
    }

    const outcome = await withOrderTransaction(async (session) => {
      const order = await Order.findOne({
        _id: paymentIntent.metadata.orderId,
        stripePaymentIntentId: paymentIntentId,
        userId,
      }).session(session);
      if (!order) {
        throw orderError('The paid payment intent is not linked to an order', 404);
      }
      if (order.status === 'Confirmed') return { order, alreadyConfirmed: true };
      if (order.status !== 'Payment Pending') {
        throw orderError('This payment order can no longer be confirmed', 409);
      }
      if (paymentIntent.amount_received !== Math.round(order.totalPrice * 100) ||
          paymentIntent.currency !== 'pkr') {
        throw orderError('Paid amount does not match the saved order total', 409);
      }

      const user = await User.findById(userId).session(session);
      if (!user) {
        throw orderError('User not found', 404);
      }

      const allocations = await reserveOrderInventory(order.products, Product, session);
      order.inventoryAllocations = allocations;
      order.inventoryStatus = allocations.length ? 'reserved' : 'not_reserved';
      order.status = 'Confirmed';

      const cartUpdate = await User.updateOne(
        { _id: userId },
        { $set: { cartData: removePurchasedCartItems(user.cartData, order.products) } },
        { session }
      );
      if (cartUpdate.matchedCount !== 1) {
        throw orderError('Could not update the cart after confirming payment', 409);
      }
      await order.save({ session });

      return { order, alreadyConfirmed: false };
    });
    orderPersisted = true;

    if (!outcome.alreadyConfirmed) {
      await notifyOwnerOfNewOrder(outcome.order);
    }
    console.log(" Stripe payment confirmed and order created:", outcome.order._id);

    res.json({
      success: true,
      message: outcome.alreadyConfirmed
        ? 'Payment was already confirmed'
        : 'Payment successful! Order placed.',
      orderId: outcome.order._id,
      order: outcome.order,
    });

  } catch (error) {
    console.error(" Payment confirmation error:", error);
    if (succeededPaymentIntentId && !orderPersisted) {
      try {
        const refundOutcome = await refundFailedOrderPayment({
          paymentIntentId: succeededPaymentIntentId,
          userId: req.user.id,
          orderId: mongoose.isValidObjectId(paymentOrderId) ? paymentOrderId : undefined,
        });
        if (refundOutcome.alreadyConfirmed) {
          return res.json({
            success: true,
            message: 'Payment was already confirmed',
            orderId: refundOutcome.order._id,
            order: refundOutcome.order,
          });
        }
      } catch (refundError) {
        console.error('Payment refund failed after order creation error:', refundError);
        return res.status(502).json({
          success: false,
          message: 'Payment succeeded but the order could not be completed or refunded automatically. Contact support with your payment reference.',
          paymentIntentId: succeededPaymentIntentId,
        });
      }
    }
    res.status(error.status || 500).json({
      success: false,
      message: succeededPaymentIntentId && !orderPersisted
        ? `Order could not be completed; the payment was refunded. ${error.status ? error.message : ''}`.trim()
        : error.status ? error.message : "Failed to confirm payment",
    });
  }
});

// Create Stripe Checkout Session (for redirect flow - keeping for reference)
app.post("/create-checkout-session", fetchUser, async (req, res) => {
  try {
    if (!stripe) {
      return res.status(503).json({
        success: false,
        message: 'Card payments are not configured on this server',
      });
    }

    const userId = req.user.id;
    const user = await User.findById(userId);
    const { name, phone, address, city } = req.body;
    
    if (!user) {
      return res.status(404).json({ success: false, message: "User not found" });
    }

    const pricing = await getPricedOrderSnapshot(user.cartData || {});
    const { products: orderProducts, totalPrice } = pricing;
    const line_items = orderProducts.map((item) => {
      const optionLabel = item.variant || item.size;
      return {
        price_data: {
          currency: 'pkr',
          product_data: {
            name: optionLabel ? `${item.name} (${optionLabel})` : item.name,
            images: [item.image],
          },
          unit_amount: Math.round(item.price * 100),
        },
        quantity: item.quantity,
      };
    });

    const tempOrder = new Order({
      userId,
      name: name || user.name,
      phone: phone || "Not provided",
      address: address || "Online Payment",
      city: city || "Online Payment",
      paymentMethod: "Stripe",
      products: orderProducts,
      subtotal: pricing.subtotal,
      productDiscount: pricing.productDiscount,
      discountedSubtotal: pricing.discountedSubtotal,
      orderDiscountPercent: pricing.orderDiscountPercent,
      orderDiscountAmount: pricing.orderDiscountAmount,
      shippingFee: pricing.shippingFee,
      totalPrice: totalPrice,
      status: "Payment Pending"
    });

    await tempOrder.save();

    const discounts = pricing.orderDiscountPercent > 0
      ? [{
        coupon: (await stripe.coupons.create({
          percent_off: pricing.orderDiscountPercent,
          duration: 'once',
          name: `Store discount ${pricing.orderDiscountPercent}%`,
        })).id,
      }]
      : [];
    const session = await stripe.checkout.sessions.create({
      payment_method_types: ["card"],
      line_items,
      ...(discounts.length ? { discounts } : {}),
      ...(pricing.shippingFee > 0 ? {
        shipping_address_collection: { allowed_countries: ['PK'] },
        shipping_options: [{
          shipping_rate_data: {
            type: 'fixed_amount',
            fixed_amount: { amount: Math.round(pricing.shippingFee * 100), currency: 'pkr' },
            display_name: 'Shipping',
          },
        }],
      } : {}),
      mode: "payment",
      success_url: `${FRONTEND_URL.replace(/\/+$/, '')}/success?session_id={CHECKOUT_SESSION_ID}&order_id=${tempOrder._id}`,
      cancel_url: `${FRONTEND_URL.replace(/\/+$/, '')}/checkout?payment=cancelled`,
      metadata: {
        userId: userId.toString(),
        orderId: tempOrder._id.toString(),
        customerName: name || user.name,
        customerPhone: phone || "Not provided",
        customerAddress: address || "Online Payment",
        customerCity: city || "Online Payment"
      },
      customer_email: user.email,
    });

    // Update order with session ID
    tempOrder.stripeSessionId = session.id;
    await tempOrder.save();

    console.log(" Temporary order created:", tempOrder._id);

    res.json({ 
      success: true, 
      sessionId: session.id,
      url: session.url
    });

  } catch (error) {
    console.error("Stripe error:", error);
    res.status(error.status || 500).json({
      success: false, 
      message: error.status ? error.message : 'Stripe session creation failed',
    });
  }
});

// Verify Payment and Update Order (for redirect flow)
app.post("/verify-payment", fetchUser, async (req, res) => {
  let succeededPaymentIntentId;
  let sessionId;
  let paymentOrderId;
  let orderPersisted = false;

  try {
    if (!stripe) {
      return res.status(503).json({
        success: false,
        message: 'Card payments are not configured on this server',
      });
    }

    sessionId = req.body.sessionId;
    const userId = req.user.id;
    if (typeof sessionId !== 'string' || !sessionId) {
      return res.status(400).json({ success: false, message: 'A valid Stripe session is required' });
    }

    const session = await stripe.checkout.sessions.retrieve(sessionId);
    if (session.payment_status !== 'paid') {
      return res.status(400).json({ success: false, message: "Payment not completed" });
    }

    if (session.metadata?.userId !== userId) {
      return res.status(403).json({ success: false, message: 'Payment does not belong to this account' });
    }

    paymentOrderId = session.metadata.orderId;
    succeededPaymentIntentId = typeof session.payment_intent === 'string'
      ? session.payment_intent
      : session.payment_intent?.id;
    if (!succeededPaymentIntentId || !mongoose.isValidObjectId(paymentOrderId)) {
      throw orderError('The paid Stripe session has no payment reference', 409);
    }
    const paidPaymentIntent = await stripe.paymentIntents.retrieve(succeededPaymentIntentId);
    if (paidPaymentIntent.status !== 'succeeded' ||
        paidPaymentIntent.currency !== 'pkr' ||
        paidPaymentIntent.amount_received !== session.amount_total) {
      throw orderError('Stripe payment details do not match the completed checkout session', 409);
    }

    const outcome = await withOrderTransaction(async (transactionSession) => {
      const order = await Order.findOne({
        stripeSessionId: sessionId,
        userId,
      }).session(transactionSession);
      if (!order) {
        throw orderError('Order not found', 404);
      }
      if (session.metadata?.orderId !== order._id.toString()) {
        throw orderError('Stripe session does not match the order', 403);
      }
      if (order.status === 'Confirmed') return { order, alreadyConfirmed: true };
      if (order.status !== 'Payment Pending') {
        throw orderError('This payment order can no longer be confirmed', 409);
      }
      if (paidPaymentIntent.amount_received !== Math.round(order.totalPrice * 100)) {
        throw orderError('Paid amount does not match the saved order total', 409);
      }

      const user = await User.findById(userId).session(transactionSession);
      if (!user) {
        throw orderError('User not found', 404);
      }

      const allocations = await reserveOrderInventory(order.products, Product, transactionSession);
      order.inventoryAllocations = allocations;
      order.inventoryStatus = allocations.length ? 'reserved' : 'not_reserved';
      order.stripePaymentIntentId = succeededPaymentIntentId;
      order.status = 'Confirmed';
      await order.save({ session: transactionSession });

      const cartUpdate = await User.updateOne(
        { _id: userId },
        { $set: { cartData: removePurchasedCartItems(user.cartData, order.products) } },
        { session: transactionSession }
      );
      if (cartUpdate.matchedCount !== 1) {
        throw orderError('Could not update the cart after confirming payment', 409);
      }

      return { order, alreadyConfirmed: false };
    });
    orderPersisted = true;

    if (!outcome.alreadyConfirmed) {
      await notifyOwnerOfNewOrder(outcome.order);
    }
    console.log(" Payment verified and order confirmed:", outcome.order._id);
    return res.json({
      success: true,
      message: outcome.alreadyConfirmed
        ? 'Payment was already confirmed'
        : 'Payment verified successfully. Purchased items were removed from your cart.',
      order: outcome.order,
    });
  } catch (error) {
    console.error(" Payment verification error:", error);
    if (succeededPaymentIntentId && !orderPersisted) {
      try {
        const refundOutcome = await refundFailedOrderPayment({
          paymentIntentId: succeededPaymentIntentId,
          userId: req.user.id,
          orderId: mongoose.isValidObjectId(paymentOrderId) ? paymentOrderId : undefined,
        });
        if (refundOutcome.alreadyConfirmed) {
          return res.json({
            success: true,
            message: 'Payment was already confirmed',
            order: refundOutcome.order,
          });
        }
      } catch (refundError) {
        console.error('Checkout-session refund failed after order creation error:', refundError);
        return res.status(502).json({
          success: false,
          message: 'Payment succeeded but the order could not be completed or refunded automatically. Contact support with your payment reference.',
          paymentIntentId: succeededPaymentIntentId,
        });
      }
    }
    return res.status(error.status || 500).json({
      success: false,
      message: succeededPaymentIntentId && !orderPersisted
        ? `Order could not be completed; the payment was refunded. ${error.status ? error.message : ''}`.trim()
        : error.status ? error.message : 'Payment verification failed',
    });
  }
});

// Get order by ID
app.get("/order/:id", fetchUser, async (req, res) => {
  try {
    const order = await Order.findOne({ _id: req.params.id, userId: req.user.id });
    
    if (!order) {
      return res.status(404).json({ success: false, message: "Order not found" });
    }

    res.json({ success: true, order });
  } catch (error) {
    console.error("Error fetching order:", error);
    res.status(500).json({ success: false, message: "Error fetching order" });
  }
});

// Get all orders (Admin only)
app.get("/allorders", fetchAdmin, async (req, res) => {
  try {
    const orders = await Order.find({})
      .sort({ date: -1 }); // Latest first

    console.log(" All orders fetched for admin");
    res.json(orders);
  } catch (error) {
    console.error(" Error fetching all orders:", error);
    res.status(500).json({ 
      success: false, 
      message: "Failed to fetch orders",
      error: error.message 
    });
  }
});

// Update order status (Admin only)
app.put("/admin/update-order-status/:orderId", fetchAdmin, async (req, res) => {
  try {
    const { orderId } = req.params;
    const { status } = req.body;

    console.log(`🔄 Updating order ${orderId} to status: ${status}`);

    const validStatuses = ["Pending", "Confirmed", "Processing", "Shipped", "Delivered", "Cancelled"];
    if (!validStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Invalid status"
      });
    }

    if (status === 'Cancelled') {
      const order = await cancelOrderWithRefund(orderId);
      return res.json({
        success: true,
        message: 'Order cancelled successfully',
        order,
      });
    }

    const order = await Order.findById(orderId);
    if (!order) {
      return res.status(404).json({
        success: false,
        message: "Order not found"
      });
    }

    const statusTransitions = {
      Pending: ['Confirmed', 'Processing', 'Cancelled'],
      Confirmed: ['Processing', 'Shipped', 'Cancelled'],
      Processing: ['Shipped', 'Delivered'],
      Shipped: ['Delivered'],
      Delivered: [],
      Cancelled: [],
    };
    if (!statusTransitions[order.status]?.includes(status)) {
      return res.status(409).json({
        success: false,
        message: `Order cannot move from ${order.status} to ${status}`,
      });
    }

    const updatedOrder = await Order.findOneAndUpdate(
      { _id: orderId, status: order.status, cancellationPending: { $ne: true } },
      { $set: { status } },
      { new: true }
    );
    if (!updatedOrder) {
      return res.status(409).json({
        success: false,
        message: 'Order status changed while this update was being applied',
      });
    }

    console.log(` Order ${orderId} status updated to: ${status}`);

    res.json({
      success: true,
      message: `Order status updated to ${status}`,
      order: updatedOrder,
    });

  } catch (error) {
    console.error(" Error updating order status:", error);
    res.status(500).json({
      success: false,
      message: "Failed to update order status",
      error: error.message
    });
  }
});

app.put("/admin/order/:orderId/pricing", fetchAdmin, async (req, res) => {
  try {
    const { orderId } = req.params;
    if (!mongoose.isValidObjectId(orderId)) {
      return res.status(400).json({ success: false, message: 'A valid order ID is required' });
    }

    const orderDiscountPercent = req.body?.orderDiscountPercent;
    const shippingFee = req.body?.shippingFee;
    const submittedProducts = req.body?.products;
    if ([orderDiscountPercent, shippingFee].some((value) =>
      (typeof value !== 'number' && typeof value !== 'string') ||
      (typeof value === 'string' && !value.trim()) ||
      !Number.isFinite(Number(value)) || Number(value) < 0
    ) || Number(orderDiscountPercent) > 100 || !Array.isArray(submittedProducts)) {
      return res.status(400).json({
        success: false,
        message: 'Enter valid product prices, a shipping fee of 0 or more, and an order discount from 0 to 100%',
      });
    }

    const order = await Order.findById(orderId);
    if (!order) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }
    if (order.paymentMethod !== 'cod' || order.status !== 'Confirmed' || order.cancellationPending) {
      return res.status(409).json({
        success: false,
        message: 'Only confirmed cash-on-delivery orders can have their bill adjusted',
      });
    }

    if (submittedProducts.length !== order.products.length) {
      return res.status(400).json({ success: false, message: 'Every ordered product needs a price' });
    }

    const seenProductIndexes = new Set();
    const updatedProducts = order.products.map((product, index) => {
      const submitted = submittedProducts.find((entry) => entry?.index === index);
      if (!submitted || seenProductIndexes.has(index) ||
          (typeof submitted.price !== 'number' && typeof submitted.price !== 'string') ||
          (typeof submitted.price === 'string' && !submitted.price.trim()) ||
          !Number.isFinite(Number(submitted.price)) || Number(submitted.price) < 0) {
        return null;
      }
      seenProductIndexes.add(index);
      const price = Math.round(Number(submitted.price) * 100) / 100;
      const previousRegularPrice = Number(product.regularPrice ?? product.price);
      const regularPrice = Math.max(previousRegularPrice, price);
      const productDiscount = Math.round(Math.max(0, regularPrice - price) * product.quantity * 100) / 100;
      return {
        product,
        price,
        regularPrice,
        productDiscount,
      };
    });
    if (updatedProducts.some((entry) => !entry)) {
      return res.status(400).json({ success: false, message: 'Enter a valid price for every ordered product' });
    }

    const products = order.products.map((product) => ({
      price: Number(product.price),
      regularPrice: Number(product.regularPrice ?? product.price),
      quantity: Number(product.quantity),
    }));
    updatedProducts.forEach((updated, index) => {
      products[index] = {
        price: updated.price,
        regularPrice: updated.regularPrice,
        quantity: Number(updated.product.quantity),
      };
    });
    const pricing = calculateOrderPricing(products, {
      shippingFee: Number(shippingFee),
      freeShippingThreshold: 0,
      orderDiscountPercent: Number(orderDiscountPercent),
    });

    order.pricingAdjustments = order.pricingAdjustments || [];
    order.pricingAdjustments.push({
      subtotal: order.subtotal ?? pricing.subtotal,
      productDiscount: order.productDiscount ?? pricing.productDiscount,
      orderDiscountPercent: Number(order.orderDiscountPercent || 0),
      orderDiscountAmount: Number(order.orderDiscountAmount || 0),
      shippingFee: Number(order.shippingFee || 0),
      totalPrice: Number(order.totalPrice || 0),
      products: order.products.map((product) => ({
        productId: product.productId,
        price: product.price,
        regularPrice: product.regularPrice ?? product.price,
        productDiscount: product.productDiscount || 0,
        quantity: product.quantity,
      })),
      updatedAt: new Date(),
    });
    updatedProducts.forEach(({ product, price, regularPrice, productDiscount }) => {
      product.price = price;
      product.regularPrice = regularPrice;
      product.discountPercent = regularPrice > 0
        ? Math.round((regularPrice - price) / regularPrice * 10000) / 100
        : 0;
      product.productDiscount = productDiscount;
    });
    order.subtotal = pricing.subtotal;
    order.productDiscount = pricing.productDiscount;
    order.discountedSubtotal = pricing.discountedSubtotal;
    order.orderDiscountPercent = pricing.orderDiscountPercent;
    order.orderDiscountAmount = pricing.orderDiscountAmount;
    order.shippingFee = pricing.shippingFee;
    order.totalPrice = pricing.totalPrice;
    await order.save();

    res.json({ success: true, message: 'Confirmed order bill updated', order });
  } catch (error) {
    console.error('Error adjusting confirmed order pricing:', error);
    res.status(500).json({ success: false, message: 'Could not adjust order pricing' });
  }
});

// Get order details for admin
app.get("/admin/order/:orderId", fetchAdmin, async (req, res) => {
  try {
    const { orderId } = req.params;
    
    const order = await Order.findById(orderId);
    
    if (!order) {
      return res.status(404).json({
        success: false,
        message: "Order not found"
      });
    }

    res.json({
      success: true,
      order: order
    });

  } catch (error) {
    console.error(" Error fetching order details:", error);
    res.status(500).json({
      success: false,
      message: "Failed to fetch order details",
      error: error.message
    });
  }
});


if (require.main === module) {
  app.listen(port, () => {
    console.log(`Server is running on port ${port}`);
  });
}

module.exports = app;