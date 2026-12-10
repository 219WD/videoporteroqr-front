const PRODUCTION_BACKEND_ORIGIN = 'https://videoporteroqr-back-3vhk.onrender.com';

function validateStoreEndpoint(name, value) {
  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error(`${name} must use the authorized production endpoint.`);
  }

  if (parsed.origin !== PRODUCTION_BACKEND_ORIGIN
    || parsed.pathname !== '/'
    || parsed.search
    || parsed.hash
    || parsed.username
    || parsed.password) {
    throw new Error(`${name} must use the authorized production endpoint.`);
  }

  return PRODUCTION_BACKEND_ORIGIN;
}

module.exports = { PRODUCTION_BACKEND_ORIGIN, validateStoreEndpoint };
