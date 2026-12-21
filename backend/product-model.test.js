const { test } = require('node:test');
const assert = require('node:assert/strict');
const { isValidGlbBuffer, isValidProductModelUrl } = require('./product-model');

const createGlbBuffer = (document = { asset: { version: '2.0' } }) => {
  const json = Buffer.from(JSON.stringify(document).padEnd(
    Math.ceil(JSON.stringify(document).length / 4) * 4,
    ' '
  ));
  const buffer = Buffer.alloc(20 + json.length);
  buffer.write('glTF', 0, 'ascii');
  buffer.writeUInt32LE(2, 4);
  buffer.writeUInt32LE(buffer.length, 8);
  buffer.writeUInt32LE(json.length, 12);
  buffer.writeUInt32LE(0x4e4f534a, 16);
  json.copy(buffer, 20);
  return buffer;
};

test('accepts a GLB with a valid version 2 header and asset chunk', () => {
  assert.equal(isValidGlbBuffer(createGlbBuffer()), true);
});

test('rejects invalid GLB headers and non-GLB JSON payloads', () => {
  const invalidMagic = createGlbBuffer();
  invalidMagic.write('nope', 0, 'ascii');
  const invalidLength = createGlbBuffer();
  invalidLength.writeUInt32LE(invalidLength.length - 1, 8);

  assert.equal(isValidGlbBuffer(invalidMagic), false);
  assert.equal(isValidGlbBuffer(invalidLength), false);
  assert.equal(isValidGlbBuffer(createGlbBuffer({ asset: { version: '1.0' } })), false);
});

test('accepts empty model URLs and HTTPS URLs only', () => {
  assert.equal(isValidProductModelUrl(''), true);
  assert.equal(isValidProductModelUrl('https://store.example/model.glb'), true);
  assert.equal(isValidProductModelUrl('http://store.example/model.glb'), false);
  assert.equal(isValidProductModelUrl('not-a-url'), false);
});
