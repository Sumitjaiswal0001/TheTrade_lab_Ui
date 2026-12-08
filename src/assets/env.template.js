// Local Runtime Environment Configuration Template
// Copy this file to 'env.js' or 'env.local.js' in the same directory (it is gitignored)
// and configure your Twelve Data API key.
(function (window) {
  window.__env = window.__env || {};

  window.__env.TWELVE_DATA_API_KEY = 'bf293d8b5fb6471587f03cd18e98742f';
  window.__env.MARKET_DATA_API_URL =
    'https://api.twelvedata.com/time_series';
})(typeof window !== 'undefined' ? window : this);
