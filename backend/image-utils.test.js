const test = require('node:test');
const assert = require('node:assert/strict');
const { normalizeLegacyImageUrl, rewriteLegacyImageUrls } = require('./image-utils');

const apiBaseUrl = 'https://ecombackend-ochre-rho.vercel.app/api';

test('rewrites legacy localhost product image URLs to the deployed API', () => {
  assert.equal(
    normalizeLegacyImageUrl(
      'http://localhost:4000/images/product.png',
      apiBaseUrl
    ),
    `${apiBaseUrl}/images/product.png`
  );
});

test('rewrites nested order images and preserves other values', () => {
  const response = {
    orders: [{
      products: [{
        image: 'http://127.0.0.1:4000/images/product.png',
        name: 'Product',
      }],
    }],
    message: 'ok',
  };

  assert.deepEqual(rewriteLegacyImageUrls(response, apiBaseUrl), {
    orders: [{
      products: [{
        image: `${apiBaseUrl}/images/product.png`,
        name: 'Product',
      }],
    }],
    message: 'ok',
  });
  assert.equal(response.orders[0].products[0].image, 'http://127.0.0.1:4000/images/product.png');
});

test('leaves unrelated URLs and localhost paths unchanged', () => {
  assert.equal(
    normalizeLegacyImageUrl('https://cdn.example.com/product.png', apiBaseUrl),
    'https://cdn.example.com/product.png'
  );
  assert.equal(
    normalizeLegacyImageUrl('http://localhost:4000/api/products', apiBaseUrl),
    'http://localhost:4000/api/products'
  );
});
