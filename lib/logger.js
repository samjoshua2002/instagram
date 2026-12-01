const util = require('node:util');
const pino = require('pino');

/**
 * One structured logger (pino). In production (or LOG_FORMAT=json) every existing console.log /
 * warn / error also goes through it, so all logs become JSON lines with a level and time without
 * rewriting each call. Locally the console stays as it is. New code can use `logger` directly.
 */
const LEVEL_OF = { debug: 'debug', info: 'info', log: 'info', warn: 'warn', error: 'error' };

function shouldUseJsonLogs(env = process.env) {
  if (env.LOG_FORMAT === 'pretty') return false;
  return env.LOG_FORMAT === 'json' || env.NODE_ENV === 'production';
}

const logger = pino({ level: process.env.LOG_LEVEL || 'info', base: undefined });

/** Sends console.<method>(...) to `target` as one log line at the matching level. */
function routeConsoleTo(target, consoleObj = console) {
  for (const [method, level] of Object.entries(LEVEL_OF)) {
    consoleObj[method] = (...args) => target[level](util.format(...args));
  }
}

/** What a request log line may contain: never the query string or headers (tokens live there). */
function requestLogFields(req) {
  return { method: req.method, path: String(req.originalUrl || req.url || '').split('?')[0] };
}

/** Per-request log (method, path, status, ms); quiet for health checks. */
function httpLogger() {
  return require('pino-http')({
    logger,
    autoLogging: { ignore: req => req.url === '/health' || req.url === '/' },
    serializers: { req: requestLogFields, res: res => ({ status: res.statusCode }) },
  });
}

function setupLogging(env = process.env) {
  const json = shouldUseJsonLogs(env);
  if (json) routeConsoleTo(logger);
  return { json };
}

module.exports = { logger, httpLogger, setupLogging, routeConsoleTo, requestLogFields, shouldUseJsonLogs };
