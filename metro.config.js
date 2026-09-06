const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname, { isCSSEnabled: true });

config.resolver.assetExts.push("wasm");
config.resolver.sourceExts = config.resolver.sourceExts.filter((e) => e !== "wasm");

// COOP/COEP headers needed by wa-sqlite (SharedArrayBuffer) — only matters for `expo start` web preview.
config.server = config.server ?? {};
const origEnhance = config.server.enhanceMiddleware;
config.server.enhanceMiddleware = (middleware, server) => {
  const m = origEnhance ? origEnhance(middleware, server) : middleware;
  return (req, res, next) => {
    res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
    res.setHeader("Cross-Origin-Embedder-Policy", "require-corp");
    return m(req, res, next);
  };
};

module.exports = config;
