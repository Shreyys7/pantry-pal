function apiErrorHandler(error, _req, res, next) {
  if (res.headersSent) return next(error);
  const status = Number(error.status || error.statusCode);
  if (status >= 400 && status < 500) {
    return res.status(status).json({ error: status === 400 ? 'Invalid request.' : 'Request could not be completed.' });
  }
  console.error('API request failed:', error.message);
  return res.status(500).json({ error: 'Internal server error.' });
}

module.exports = apiErrorHandler;
