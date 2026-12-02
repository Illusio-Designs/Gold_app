const { createHash, randomUUID } = require("node:crypto");
const fs = require("node:fs/promises");
const path = require("node:path");
const sharp = require("sharp");
const { fetchErpImage } = require("./stockSyncService");

const IMAGE_DIR = path.join(__dirname, "../uploads/products");
const MAX_BYTES = 100_000;

async function compressImage(input) {
  const metadata = await sharp(input, { limitInputPixels: 40_000_000 }).metadata();
  if (!metadata.width || !metadata.height) throw new Error("ERP image has no dimensions.");

  for (const width of [1600, 1200, 900, 700, 500, 350, 240, 160, 100]) {
    for (const quality of [80, 65, 50, 35, 20]) {
      const output = await sharp(input, { limitInputPixels: 40_000_000 })
        .rotate()
        .resize({ width, withoutEnlargement: true })
        .webp({ quality, effort: 4 })
        .toBuffer();
      if (output.length <= MAX_BYTES) return output;
    }
  }
  throw new Error("ERP image cannot be compressed below 100 KB.");
}

async function storeErpImages(urls, imageVersion = "") {
  if (!urls?.length) return [];
  await fs.mkdir(IMAGE_DIR, { recursive: true });
  const stored = [];

  for (const url of urls) {
    const source = new URL(url);
    const file = source.searchParams.get("path");
    if (!file) throw new Error("ERP image reference is missing its file name.");
    const name = "erp-" + createHash("sha256").update(url + imageVersion).digest("hex").slice(0, 32) + ".webp";
    const target = path.join(IMAGE_DIR, name);
    try {
      const existing = await fs.stat(target);
      if (existing.size > 0 && existing.size <= MAX_BYTES) {
        stored.push(name);
        continue;
      }
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }

    const { buffer } = await fetchErpImage(file);
    const compressed = await compressImage(buffer);
    const temporary = path.join(IMAGE_DIR, `.${name}.${randomUUID()}.tmp`);
    try {
      await fs.writeFile(temporary, compressed, { flag: "wx" });
      await fs.rename(temporary, target);
    } finally {
      await fs.rm(temporary, { force: true });
    }
    stored.push(name);
  }
  return stored;
}

module.exports = { storeErpImages, compressImage, MAX_BYTES };
