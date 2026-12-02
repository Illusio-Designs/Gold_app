const { fetchErpImage } = require("../services/stockSyncService");
const { compressImage } = require("../services/erpImageStorage");
const { createHash } = require("node:crypto");
const fs = require("node:fs/promises");
const path = require("node:path");
const cacheDir = path.join(__dirname, "../uploads/erp-cache");
const inFlight = new Map();
async function cachedImage(imagePath) {
  const file = path.join(cacheDir, createHash("sha256").update(imagePath).digest("hex") + ".webp");
  try {
    const stat = await fs.stat(file);
    if (Date.now() - stat.mtimeMs < 86400000) return await fs.readFile(file);
  } catch (e) { if (e.code !== "ENOENT") throw e; }
  if (inFlight.has(file)) return inFlight.get(file);
  const pending = (async () => {
    const { buffer } = await fetchErpImage(imagePath);
    const output = await compressImage(buffer);
    await fs.mkdir(cacheDir, { recursive: true });
    await fs.writeFile(file, output);
    return output;
  })();
  inFlight.set(file, pending);
  try { return await pending; } finally { inFlight.delete(file); }
}

// Public image proxy: fetches a product image from the ERP (relative path) and
// streams it back, so the browser/app can display ERP images without reaching
// the whitelisted ERP host directly. Only relative paths are allowed (no SSRF).
async function proxyImage(req, res) {
  const p = req.query.path;
  if (!p || typeof p !== "string") {
    return res.status(400).send("missing path");
  }
  // Safety: only relative ERP paths — reject absolute URLs and traversal.
  if (/^[a-z]+:\/\//i.test(p) || p.includes("..")) {
    return res.status(400).send("bad path");
  }
  try {
    const buffer = await cachedImage(p);
    res.set("Content-Type", "image/webp");
    res.set("Cache-Control", "public, max-age=86400");
    return res.send(buffer);
  } catch (e) {
    // Image missing/unreachable — 404 so the <img> falls back to a placeholder.
    return res.status(404).end();
  }
}

module.exports = { proxyImage };
