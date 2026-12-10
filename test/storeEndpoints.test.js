const test = require('node:test');
const assert = require('node:assert/strict');
const { PRODUCTION_BACKEND_ORIGIN, validateStoreEndpoint } = require('../utils/storeEndpoints.js');

test('store builds accept only the authorized production backend and socket endpoint', () => {
  assert.equal(validateStoreEndpoint('backend', PRODUCTION_BACKEND_ORIGIN), PRODUCTION_BACKEND_ORIGIN);
  assert.equal(validateStoreEndpoint('socket', `${PRODUCTION_BACKEND_ORIGIN}/`), PRODUCTION_BACKEND_ORIGIN);
});

test('store builds reject staging, local, HTTP, alternate-host and path endpoints', () => {
  const invalid = [
    'https://videoporteroqr-back-staging.onrender.com',
    'https://localhost:3000',
    'http://videoporteroqr-back-3vhk.onrender.com',
    'https://videoporteroqr-back-3vhk.onrender.com.evil.example',
    'https://videoporteroqr-back-3vhk.onrender.com:8443',
    'https://videoporteroqr-back-3vhk.onrender.com/api',
  ];
  for (const value of invalid) {
    assert.throws(() => validateStoreEndpoint('endpoint', value), /authorized production endpoint/);
  }
});
