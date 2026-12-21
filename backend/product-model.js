const MAX_PRODUCT_MODEL_URL_LENGTH = 2048;

const isValidProductModelUrl = (value) => {
  if (typeof value !== 'string' || value.length > MAX_PRODUCT_MODEL_URL_LENGTH) {
    return false;
  }
  if (!value) return true;

  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
};

const isValidGlbBuffer = (buffer) => {
  if (!Buffer.isBuffer(buffer) || buffer.length < 20 ||
      buffer.toString('ascii', 0, 4) !== 'glTF' ||
      buffer.readUInt32LE(4) !== 2 ||
      buffer.readUInt32LE(8) !== buffer.length ||
      buffer.readUInt32LE(16) !== 0x4e4f534a) {
    return false;
  }

  const jsonChunkLength = buffer.readUInt32LE(12);
  if (jsonChunkLength < 2 || 20 + jsonChunkLength > buffer.length) {
    return false;
  }

  try {
    const document = JSON.parse(buffer.toString('utf8', 20, 20 + jsonChunkLength).trim());
    return typeof document.asset?.version === 'string' && document.asset.version.startsWith('2.');
  } catch {
    return false;
  }
};

module.exports = { isValidGlbBuffer, isValidProductModelUrl };
