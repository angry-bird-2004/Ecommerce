const normalizeLegacyImageUrl = (value, publicApiBaseUrl) => {
  if (typeof value !== 'string') return value;

  try {
    const url = new URL(value);
    if (!['localhost', '127.0.0.1'].includes(url.hostname)) return value;

    const match = url.pathname.match(/^\/images\/([^/]+)$/);
    if (!match) return value;

    return `${publicApiBaseUrl}/images/${match[1]}${url.search}${url.hash}`;
  } catch {
    return value;
  }
};

const rewriteLegacyImageUrls = (value, publicApiBaseUrl) => {
  if (typeof value === 'string') {
    return normalizeLegacyImageUrl(value, publicApiBaseUrl);
  }
  if (Array.isArray(value)) {
    return value.map((entry) => rewriteLegacyImageUrls(entry, publicApiBaseUrl));
  }
  if (!value || typeof value !== 'object') return value;

  const jsonValue = typeof value.toJSON === 'function' ? value.toJSON() : value;
  if (jsonValue !== value) {
    return rewriteLegacyImageUrls(jsonValue, publicApiBaseUrl);
  }
  if (value instanceof Date) return value;

  return Object.fromEntries(Object.entries(value).map(([key, entry]) => [
    key,
    rewriteLegacyImageUrls(entry, publicApiBaseUrl),
  ]));
};

module.exports = { normalizeLegacyImageUrl, rewriteLegacyImageUrls };
