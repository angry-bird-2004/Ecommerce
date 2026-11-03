const app = require('../index');

module.exports = (req, res) => {
  const requestUrl = new URL(req.url, 'http://localhost');
  const apiPath = requestUrl.searchParams.get('__api_path');

  if (apiPath !== null) {
    requestUrl.searchParams.delete('__api_path');
    const query = requestUrl.searchParams.toString();
    req.url = `${apiPath.startsWith('/') ? apiPath : `/${apiPath}`}${query ? `?${query}` : ''}`;
  }

  return app(req, res);
};
