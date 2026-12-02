const { db } = require("../config/db");
const { config } = require("../config/environment");
const { getErpSettings } = require("./erpSettingsService");
const { fetchStockChanges } = require("./stockSyncService");
const { asWallClock, formatWallClock, erpWallClock, readVendorDate } = require("../utils/erpSyncDate");
const { parseProductImages } = require("../utils/productImages");
const { storeErpImages } = require("./erpImageStorage");

const LOCK_NAME = "amrut_erp_inventory_import";
const RESULT_KEYS = ["lstresult", "lstResult", "LstResult", "Data", "data", "Result", "result"];
const ERP_IMAGE_PATH = "/api/products/erp/image";

function stockRows({ status, data }) {
  if (status < 200 || status >= 300) {
    throw new Error(`ERP stock API returned HTTP ${status}.`);
  }
  const rows = Array.isArray(data)
    ? data
    : RESULT_KEYS.map((key) => data?.[key]).find(Array.isArray);
  if (!rows) throw new Error("ERP did not return a stock list. Check the API URL, key and company ID.");
  return rows;
}

function readImages(row) {
  const imageFlag = row.HasTagImage;
  if ([false, 0, "0"].includes(imageFlag)) return [];
  const additional = Array.isArray(row.Images) ? row.Images : [];
  const paths = [row.imageurl, ...additional];
  if (paths.every((path) => path == null) && ![true, 1, "1"].includes(imageFlag)) return null;
  const base = config.BASE_URLS.PRODUCTION.replace(/\/+$/, "");
  const fileNames = paths.flatMap((value) => {
    const path = typeof value === "string" ? value : value?.imageurl ?? value?.url ?? value?.path;
    if (typeof path !== "string") return [];
    const name = path.trim().split(/[?#]/)[0].split(/[\\/]/).pop();
    return name && !name.includes("..") ? [name] : [];
  });
  if (!fileNames.length && [true, 1, "1"].includes(imageFlag)) return null;
  const uniqueNames = new Map();
  for (const name of fileNames) {
    if (!uniqueNames.has(name.toLowerCase())) uniqueNames.set(name.toLowerCase(), name);
  }
  return [...uniqueNames.values()].map((name) => `${base}${ERP_IMAGE_PATH}?path=${encodeURIComponent(name)}`);
}

function productImages(existing, imported) {
  const images = parseProductImages(existing);
  if (imported === null) return JSON.stringify(images);
  const manualImages = images.filter((image) =>
    !image.includes(`${ERP_IMAGE_PATH}?path=`) && !/^erp-[a-f0-9]{32}\.webp$/.test(image));
  return JSON.stringify([...new Set([...imported, ...manualImages])]);
}

async function backfillLegacyImages(connection, companyId) {
  const [rows] = await connection.query(`
    SELECT p.id, p.image FROM products p
    JOIN erp_imported_products ep ON ep.product_id = p.id
    WHERE ep.company_id = ? AND p.image LIKE '%/api/products/erp/image?path=%'
    LIMIT 50`, [companyId]);
  let converted = 0;
  for (const row of rows) {
    const urls = parseProductImages(row.image).filter((image) =>
      image.includes(`${ERP_IMAGE_PATH}?path=`));
    try {
      const files = await storeErpImages(urls);
      const images = productImages(row.image, files);
      const [result] = await connection.query(
        "UPDATE products SET image = ? WHERE id = ? AND image = ?",
        [images, row.id, row.image]);
      converted += result.affectedRows || 0;
    } catch (error) {
      console.error("ERP image backfill failed for product", row.id, error.message);
    }
  }
  return converted;
}

function mapStockRows(rows) {
  const byTag = new Map();
  for (const [index, row] of rows.entries()) {
    const sku = String(row?.TagNo || row?.Barcode || "").trim();
    const category = String(row?.GroupName || "").trim();
    const name = String(row?.ItemName || row?.SubItemName || "").trim();
    const stock = row?.IsStock;
    const tag = String(row?.TagID ?? row?.SKUID ?? sku).trim();
    const group = String(row?.ItemGroupID ?? category).trim();
    if (!sku || sku.length > 100 || !tag || tag.length > 100 ||
        !group || group.length > 255 || !category || !name ||
        ![true, false, 1, 0, "1", "0"].includes(stock)) {
      throw new Error(`ERP row ${index + 1} is missing a valid SKU, category, name or stock status.`);
    }

    const purity = [row.ItemName, row.GroupName, row.ItemShortName]
      .filter(Boolean).join(" ").match(/(\d{1,2})\s*(?:CT|KT|K)\b/i);
    const available = stock === true || stock === 1 || stock === "1";
    const date = vendorUpdateDate(row);
    const timestamp = asWallClock(date) || 0;
    const label = Number(row.Label) || 0;
    const previous = byTag.get(tag);
    // Prefer the latest record. At equal timestamps prefer a stock-out over
    // availability, then prefer the positive stock line over its reversal.
    if (previous && (previous.timestamp > timestamp ||
        (previous.timestamp === timestamp && Number(previous.available) < Number(available)) ||
        (previous.timestamp === timestamp && previous.available === available && previous.label >= label))) {
      continue;
    }

    byTag.set(tag, {
      tag,
      sku,
      category,
      group,
      name,
      images: readImages(row),
      imageVersion: String(row.LastImageModifyDate || ""),
      netWeight: row.NetWt ?? null,
      grossWeight: row.GrossWt ?? null,
      size: row.Size1 || null,
      purity: purity ? `${purity[1]}K` : (row.Touch ?? null),
      pieces: row.Pcs ?? 1,
      markAmount: row.LabourAmt ?? 0,
      available,
      timestamp,
      label,
    });
  }

  const products = [...byTag.values()];
  const skus = new Set(products.map(({ sku }) => sku.toLowerCase()));
  if (skus.size !== products.length) {
    throw new Error("ERP returned the same SKU for different stock tags.");
  }
  return products;
}

function vendorUpdateDate(row) {
  const { TIME_ZONE } = config.ERP;
  return readVendorDate(row.lastupdatedate ?? row.LastUpdateDate ?? row.LastUpdatedDate, TIME_ZONE) ||
    readVendorDate(row.lastsyncdate ?? row.LastSyncDate, TIME_ZONE);
}

async function checkErpConnection() {
  const settings = await getErpSettings(true);
  const cutoff = erpWallClock(Date.now(), config.ERP.TIME_ZONE);
  stockRows(await fetchStockChanges(cutoff, settings));
}

async function syncStock() {
  const connection = await db.promise().getConnection();
  let locked = false;
  try {
    const [[lock]] = await connection.query("SELECT GET_LOCK(?, 0) AS acquired", [LOCK_NAME]);
    locked = lock.acquired === 1;
    if (!locked) throw new Error("Another ERP stock import is running.");

    const settings = await getErpSettings(true, connection);
    const companyId = Number(settings.companyId);
    const initialDate = config.ERP.INITIAL_SYNC_DATE;
    if (!Number.isFinite(asWallClock(initialDate))) {
      throw new Error("RG_INITIAL_SYNC_DATE must use YYYY-MM-DD HH:mm:ss.");
    }
    const startedAt = erpWallClock(Date.now(), config.ERP.TIME_ZONE);
    if (initialDate > startedAt) throw new Error("RG_INITIAL_SYNC_DATE cannot be in the future.");

    await connection.query(`
      CREATE TABLE IF NOT EXISTS erp_stock_sync_state (
        company_id INT PRIMARY KEY,
        last_sync_date CHAR(19) NOT NULL
      ) ENGINE=InnoDB`);
    const [[state]] = await connection.query(
      "SELECT last_sync_date FROM erp_stock_sync_state WHERE company_id = ?", [companyId]
    );
    const previousDate = state?.last_sync_date ?? initialDate;
    const previousTime = asWallClock(previousDate);
    if (!Number.isFinite(previousTime) || previousDate > startedAt) {
      throw new Error("The saved ERP sync date is invalid.");
    }

    // Replay the checkpoint second to cover multiple records sharing a timestamp.
    const lastSyncDate = state ? formatWallClock(previousTime - 1000) : initialDate;
    const rows = stockRows(await fetchStockChanges(lastSyncDate, settings));
    const products = mapStockRows(rows);
    const stats = { received: products.length, inserted: 0, updated: 0, manualSkuConflicts: 0,
      removedFromFeed: 0, lastSyncDate, checkpoint: previousDate };

    // A response without reliable vendor timestamps can be applied safely but
    // must not move the checkpoint past changes that have not been seen.
    let nextDate = previousDate;
    for (const row of rows) {
      const date = vendorUpdateDate(row);
      if (!date) {
        nextDate = previousDate;
        break;
      }
      if (date > nextDate && date <= startedAt) nextDate = date;
    }
    await connection.query(`
      CREATE TABLE IF NOT EXISTS erp_imported_products (
        product_id INT PRIMARY KEY,
        company_id INT NOT NULL,
        erp_tag VARCHAR(100) NOT NULL,
        withdrawn_by_erp BOOLEAN NOT NULL DEFAULT FALSE,
        UNIQUE (company_id, erp_tag),
        FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
      ) ENGINE=InnoDB`);

    await connection.query(`
      CREATE TABLE IF NOT EXISTS erp_imported_categories (
        company_id INT NOT NULL,
        erp_group VARCHAR(255) NOT NULL,
        category_id INT NOT NULL,
        PRIMARY KEY (company_id, erp_group),
        FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE CASCADE
      ) ENGINE=InnoDB`);

    if (!products.length) {
      stats.imagesBackfilled = await backfillLegacyImages(connection, companyId);
      return stats;
    }

    for (const product of products) {
      product.storedImages = product.images === null
        ? null
        : await storeErpImages(product.images, product.imageVersion);
    }

    await connection.beginTransaction();
    try {
      const categoryIds = new Map();
      for (const product of products) {
        const [[existing]] = await connection.query(`
          SELECT p.id, p.image, p.stock_status, ep.withdrawn_by_erp
          FROM erp_imported_products ep JOIN products p ON p.id = ep.product_id
          WHERE ep.company_id = ? AND ep.erp_tag = ? FOR UPDATE`, [companyId, product.tag]);
        const [[skuOwner]] = await connection.query(
          "SELECT id FROM products WHERE sku = ? FOR UPDATE", [product.sku]
        );
        if (skuOwner && skuOwner.id !== existing?.id) {
          stats.manualSkuConflicts++;
          // Keep unresolved conflicts in the replay window. They can be
          // imported once the conflicting catalogue SKU is corrected.
          const conflictDate = formatWallClock(product.timestamp);
          if (conflictDate < nextDate) nextDate = conflictDate > previousDate ? conflictDate : previousDate;
          continue;
        }

        if (!categoryIds.has(product.group)) {
          const [[mapping]] = await connection.query(
            "SELECT category_id FROM erp_imported_categories WHERE company_id = ? AND erp_group = ?",
            [companyId, product.group]
          );
          if (mapping) {
            await connection.query("UPDATE categories SET name = ? WHERE id = ?",
              [product.category, mapping.category_id]);
            categoryIds.set(product.group, mapping.category_id);
          } else {
            const [created] = await connection.query(
              "INSERT INTO categories (name, status) VALUES (?, 'active')",
              [product.category]
            );
            await connection.query(`
              INSERT INTO erp_imported_categories (company_id, erp_group, category_id)
              VALUES (?, ?, ?)`, [companyId, product.group, created.insertId]);
            categoryIds.set(product.group, created.insertId);
          }
        }

        const values = [categoryIds.get(product.group), product.name, productImages(existing?.image, product.storedImages),
          product.netWeight, product.grossWeight, product.size, product.purity,
          product.pieces, product.markAmount];

        if (existing) {
          // Only restore a piece this import previously withdrew. Local orders
          // and reservations can also mark pieces unavailable.
          const withdrawn = !product.available &&
            (existing.stock_status === "available" || existing.withdrawn_by_erp);
          let stock = existing.stock_status;
          if (withdrawn && stock === "available") stock = "out_of_stock";
          if (product.available && existing.withdrawn_by_erp && stock === "out_of_stock") {
            stock = "available";
          }
          await connection.query(`
            UPDATE products SET category_id = ?, name = ?, image = ?, net_weight = ?,
              gross_weight = ?, size = ?, purity = ?, pieces = ?, mark_amount = ?,
              sku = ?, stock_status = ?
            WHERE id = ?`, [...values, product.sku, stock, existing.id]);
          await connection.query(
            "UPDATE erp_imported_products SET withdrawn_by_erp = ? WHERE product_id = ?",
            [Boolean(withdrawn), existing.id]
          );
          stats.updated++;
        } else {
          const [created] = await connection.query(`
            INSERT INTO products (category_id, name, image, net_weight, gross_weight,
              size, purity, pieces, mark_amount, sku, status, stock_status)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?)`,
          [...values, product.sku, product.available ? "available" : "out_of_stock"]);
          await connection.query(`
            INSERT INTO erp_imported_products (product_id, company_id, erp_tag, withdrawn_by_erp)
            VALUES (?, ?, ?, ?)`, [created.insertId, companyId, product.tag, !product.available]);
          stats.inserted++;
        }
      }

      if (nextDate > previousDate) {
        await connection.query(`
          INSERT INTO erp_stock_sync_state (company_id, last_sync_date) VALUES (?, ?)
          ON DUPLICATE KEY UPDATE last_sync_date = VALUES(last_sync_date)`, [companyId, nextDate]);
      }

      await connection.commit();
      stats.checkpoint = nextDate;
    } catch (error) {
      await connection.rollback();
      throw error;
    }
    stats.imagesBackfilled = await backfillLegacyImages(connection, companyId);
    return stats;
  } finally {
    try {
      if (locked) await connection.query("SELECT RELEASE_LOCK(?)", [LOCK_NAME]);
    } finally {
      connection.release();
    }
  }
}

module.exports = { syncStock, checkErpConnection };
