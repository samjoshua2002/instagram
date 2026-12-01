const helmet = require('helmet');

/**
 * Helmet's secure headers (nosniff, SAMEORIGIN framing, HSTS, referrer policy, no X-Powered-By),
 * with three defaults turned off because they would break this server:
 *  - Content-Security-Policy: the Instagram sign-in popups in routes/auth.js use inline scripts.
 *  - Cross-Origin-Opener-Policy: those popups postMessage the window that opened them.
 *  - Cross-Origin-Resource-Policy same-origin: the frontend loads /stickers and /uploads from another origin.
 */
function securityHeaders() {
  return helmet({
    contentSecurityPolicy: false,
    crossOriginOpenerPolicy: false,
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  });
}

module.exports = { securityHeaders };
