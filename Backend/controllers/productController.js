const productModel = require("../models/product");
const sharp = require("sharp");
const path = require("path");
const fs = require("fs");
const imageProcessingService = require("../services/imageProcessingService");
const { hasProductImages, parseProductImages, withProductImages } = require("../utils/productImages");

const multer = require("multer");
const xlsx = require("xlsx");
const socketService = require("../services/socketService");
const { createUser: createUserModel } = require("../models/user");

// A storefront (non-admin) request carries no admin Bearer token, so drafts and
// sold-out pieces are hidden from it. (getAllProducts instead checks the decoded
// user type, since its route runs optionalAuth.)
function isStorefrontRequest(req) {
  return (
    !req.headers.authorization ||
    !req.headers.authorization.startsWith("Bearer ")
  );
}
const { db } = require("../config/db");
const { executeQuery, checkConnection } = require("../utils/dbHelper");
const { getBaseUrl } = require("../config/environment");

// Create new product
async function createProduct(req, res) {
  try {
    // Validate required fields
    if (!req.body.category_id || req.body.category_id === "") {
      return res.status(400).json({ error: "Category is required" });
    }

    if (!req.body.name || req.body.name.trim() === "") {
      return res.status(400).json({ error: "Product name is required" });
    }

    let imageFilename = null;

    // Process uploaded image if present
    if (req.file) {
      try {
        // Use the new image processing service with watermark
        const processedPath = await imageProcessingService.processProductImage(
          req.file.path,
          req.file.filename
        );
        imageFilename = path.basename(processedPath);
        // Original file is automatically deleted by the service
      } catch (imageError) {
        // Don't continue without proper image processing - return error
        return res.status(500).json({
          error: "Image processing failed",
          details: imageError.message,
        });
      }
    }

    const product = {
      category_id: req.body.category_id,
      name: req.body.name,
      image: imageFilename,
      net_weight: req.body.net_weight || null,
      gross_weight: req.body.gross_weight || null,
      size: req.body.size || null,
      sku: req.body.sku || null,
      purity: req.body.purity || null,
      pieces: req.body.pieces || null,
      mark_amount: req.body.mark_amount || null,
      status: "draft",
      stock_status: "available",
    };

    // Convert empty strings to null for database compatibility
    Object.keys(product).forEach((key) => {
      if (product[key] === "") {
        product[key] = null;
      }
    });

    productModel.createProduct(product, (err, result) => {
      if (err) {
        return res.status(500).json({ error: err.message });
      }

      // Get the created product for real-time update
      const productId = result.insertId;
      productModel.getProductById(productId, (getErr, productResults) => {
        if (!getErr && productResults.length > 0) {
          // Emit real-time update
          socketService.notifyProductUpdate(productResults[0], "created");
        }
      });

      res.status(201).json({
        message: "Product created successfully",
        productId: productId,
        images: parseProductImages(product.image),
      });
    });
  } catch (error) {
    res.status(500).json({ error: "Internal server error" });
  }
}

// Get all products (only available ones for frontend)
function getAllProducts(req, res) {
  // Only a genuine admin gets the full catalogue (incl. out-of-stock / drafts).
  // Logged-in consumer and business users also send a Bearer token, so we must
  // check the decoded user type (populated by optionalAuth), not merely whether
  // an Authorization header is present.
  const isAdmin = req.user && req.user.type === "admin";

  if (!isAdmin) {
    // Frontend request - only show available products
    productModel.getAvailableProducts((err, results) => {
      if (err) {
        return res.status(500).json({ error: err.message });
      }
      res.json(results.filter(hasProductImages).map(withProductImages));
    });
  } else {
    // Admin request - show all products including stock status
    productModel.getAllProducts((err, results) => {
      if (err) {
        return res.status(500).json({ error: err.message });
      }
      res.json(results.map(withProductImages));
    });
  }
}

// Paged storefront catalogue. The unpaged endpoint remains for older clients.
function getProductPage(req, res) {
  const limit = Math.min(60, Math.max(1, Number.parseInt(req.query.limit, 10) || 24));
  const offset = Math.max(0, Number.parseInt(req.query.offset, 10) || 0);
  const categoryId = Number.parseInt(req.query.categoryId, 10);
  const conditions = ["status = 'active'", "stock_status != 'out_of_stock'",
    "image IS NOT NULL", "image NOT IN ('', '[]', 'null')"];
  const params = [];
  if (Number.isInteger(categoryId) && categoryId > 0) {
    conditions.push('category_id = ?');
    params.push(categoryId);
  }
  const where = conditions.join(' AND ');
  db.query(`SELECT * FROM products WHERE ${where} ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?`,
    [...params, limit + 1, offset], (error, rows) => {
      if (error) return res.status(500).json({ success: false, error: 'Catalog unavailable' });
      const visible = rows.filter(hasProductImages).slice(0, limit).map(withProductImages);
      res.json({ success: true, data: visible, pagination: {
        limit, offset, hasMore: rows.length > limit,
      } });
    });
}

// Get product by SKU
function getProductBySku(req, res) {
  const { sku } = req.params;

  if (!sku) {
    return res.status(400).json({ error: "SKU is required" });
  }

  productModel.getProductBySku(sku, (err, results) => {
    if (err) {
      return res.status(500).json({ error: err.message });
    }

    if (results.length === 0) {
      return res.status(404).json({ error: "Product not found" });
    }

    if (isStorefrontRequest(req) && !hasProductImages(results[0])) {
      return res.status(404).json({ error: "Product not found" });
    }
    res.json(withProductImages(results[0]));
  });
}

// Get product by ID
function getProductById(req, res) {
  const { id } = req.params;
  productModel.getProductById(id, (err, result) => {
    if (err) {
      return res.status(500).json({
        success: false,
        message: "Error fetching product",
        error: err.message,
      });
    }
    if (!result.length) {
      return res.status(404).json({
        success: false,
        message: "Product not found",
        error: "Product not found",
      });
    }

    const product = result[0];

    // Storefront (token-less) callers must not see draft or sold-out pieces —
    // otherwise a stale detail link could open an item that's already gone in
    // the other app. Admin/dashboard requests (Bearer token) still see all.
    if (
      isStorefrontRequest(req) &&
      (product.status !== "active" || product.stock_status === "out_of_stock" ||
        !hasProductImages(product))
    ) {
      return res.status(404).json({
        success: false,
        message: "Product not found",
        error: "Product not available",
      });
    }

    res.json({
      success: true,
      data: withProductImages(product),
    });
  });
}

// Update product
async function updateProduct(req, res) {
  try {
    const { id } = req.params;

    // Validate required fields
    if (!req.body.category_id || req.body.category_id === "") {
      return res.status(400).json({ error: "Category is required" });
    }

    if (!req.body.name || req.body.name.trim() === "") {
      return res.status(400).json({ error: "Product name is required" });
    }

    let imageFilename = req.body.image || null; // Keep existing image if no new one uploaded

    // Process uploaded image if present
    if (req.file) {
      try {
        // Use the new image processing service with watermark
        const processedPath = await imageProcessingService.processProductImage(
          req.file.path,
          req.file.filename
        );
        imageFilename = path.basename(processedPath);
        // Original file is automatically deleted by the service
      } catch (imageError) {
        // Don't continue without proper image processing - return error
        return res.status(500).json({
          error: "Image processing failed",
          details: imageError.message,
        });
      }
    }

    const product = {
      category_id: req.body.category_id,
      name: req.body.name,
      image: imageFilename,
      net_weight: req.body.net_weight || null,
      gross_weight: req.body.gross_weight || null,
      size: req.body.size || null,
      sku: req.body.sku || null,
      purity: req.body.purity || null,
      pieces: req.body.pieces || null,
      mark_amount: req.body.mark_amount || null,
    };

    // Convert empty strings to null for database compatibility
    Object.keys(product).forEach((key) => {
      if (product[key] === "") {
        product[key] = null;
      }
    });

    productModel.updateProduct(id, product, (err, result) => {
      if (err) {
        return res.status(500).json({ error: err.message });
      }

      // Get the updated product for real-time update
      productModel.getProductById(id, (getErr, productResults) => {
        if (!getErr && productResults.length > 0) {
          // Emit real-time update
          socketService.notifyProductUpdate(productResults[0], "updated");
        }
      });

      res.json({ message: "Product updated successfully" });
    });
  } catch (error) {
    res.status(500).json({ error: "Internal server error" });
  }
}

// Delete product
function deleteProduct(req, res) {
  const { id } = req.params;

  // Get product info before deletion for real-time update
  productModel.getProductById(id, (getErr, productResults) => {
    const productToDelete = getErr ? null : productResults[0];

    productModel.deleteProduct(id, (err, result) => {
      if (err) {
        return res.status(500).json({ error: err.message });
      }

      // Emit real-time update with deleted product info
      if (productToDelete) {
        socketService.notifyProductUpdate(productToDelete, "deleted");
      }

      res.json({ message: "Product deleted successfully" });
    });
  });
}

// Upload multiple product images
async function uploadProductImages(req, res) {
  const { productId } = req.params;
  if (!req.files || req.files.length === 0) {
    return res.status(400).json({ error: "No files uploaded" });
  }
  try {
    const savedImages = [];
    for (const file of req.files) {
      // Use the new image processing service with watermark
      const processedPath = await imageProcessingService.processProductImage(
        file.path,
        file.filename
      );
      const outputFilename = path.basename(processedPath);

      // Original file is automatically deleted by the service
      await new Promise((resolve, reject) => {
        productModel.addProductImage(
          productId,
          outputFilename,
          (err, result) => {
            if (err) reject(err);
            else {
              savedImages.push(outputFilename);
              resolve();
            }
          }
        );
      });
    }
    res.json({ message: "Images uploaded successfully", images: savedImages });
  } catch (err) {
    res
      .status(500)
      .json({ error: "Image upload failed", details: err.message });
  }
}

// Get all images for a product
function getProductImages(req, res) {
  const { productId } = req.params;
  productModel.getProductImages(productId, (err, images) => {
    if (err) {
      return res.status(500).json({ error: err.message });
    }
    res.json(images);
  });
}

// Delete a product image
function deleteProductImage(req, res) {
  const { productId, imageIndex } = req.params;
  const index = parseInt(imageIndex);

  if (isNaN(index) || index < 0) {
    return res.status(400).json({ error: "Invalid image index" });
  }

  productModel.deleteProductImage(productId, index, (err, result) => {
    if (err) {
      return res.status(500).json({ error: err.message });
    }
    res.json({ message: "Product image deleted successfully" });
  });
}

// Get all products by category
// Resolve a product's image URLs: prefer a cleaned/watermarked .webp, then an
// existing .webp, then a processed .webp, finally the original upload. Returns
// the product augmented with processed/original/primary image URLs.
function withResolvedImageUrls(product) {
  product = withProductImages(product);
  let processedImageUrl = null;
  let originalImageUrl = null;
  let finalImageUrl = null;

  if (typeof product.image === "string" && /^https?:\/\//i.test(product.image)) {
    originalImageUrl = product.image;
    finalImageUrl = product.image;
  } else if (product.image) {
    originalImageUrl = `${getBaseUrl()}/uploads/products/${product.image}`;
    const baseName = product.image.split(".")[0];
    const cleanedImageName = `${baseName}-cleaned.webp`;
    const cleanedImagePath = path.join(
      __dirname,
      "../uploads/products",
      cleanedImageName
    );

    if (fs.existsSync(cleanedImagePath)) {
      processedImageUrl = `${getBaseUrl()}/uploads/products/${cleanedImageName}`;
      finalImageUrl = processedImageUrl;
    } else if (product.image.endsWith(".webp")) {
      processedImageUrl = originalImageUrl;
      finalImageUrl = processedImageUrl;
    } else {
      const processedImageName = `${baseName}.webp`;
      const processedImagePath = path.join(
        __dirname,
        "../uploads/products",
        processedImageName
      );
      if (fs.existsSync(processedImagePath)) {
        processedImageUrl = `${getBaseUrl()}/uploads/products/${processedImageName}`;
        finalImageUrl = processedImageUrl;
      } else {
        processedImageUrl = null;
        finalImageUrl = originalImageUrl;
      }
    }
  }

  return {
    ...product,
    processedImageUrl,
    originalImageUrl,
    imageUrl: finalImageUrl,
    hasProcessedImage: !!processedImageUrl,
  };
}

function getProductsByCategory(req, res) {
  const { categoryId } = req.params;

  // First, let's check if the category exists and is active
  const categoryCheckSql =
    "SELECT id, name, status FROM categories WHERE id = ?";
  db.query(categoryCheckSql, [categoryId], (categoryErr, categoryResults) => {
    if (categoryErr) {
      return res.status(500).json({ error: categoryErr.message });
    }

    if (categoryResults.length === 0) {
      return res.status(404).json({ error: "Category not found" });
    }

    const category = categoryResults[0];
    // Now let's check all products for this category (including draft ones for debugging)
    const allProductsSql =
      "SELECT id, name, sku, status, category_id FROM products WHERE category_id = ?";
    db.query(
      allProductsSql,
      [categoryId],
      (allProductsErr, allProductsResults) => {
        if (allProductsErr) {
          return res.status(500).json({ error: allProductsErr.message });
        }

        // Now get products based on request type
        const getProductsFunction = isStorefrontRequest(req)
          ? productModel.getAvailableProductsByCategory
          : productModel.getProductsByCategory;

        getProductsFunction(categoryId, (err, results) => {
          if (err) {
            return res.status(500).json({ error: err.message });
          }

          // Process results to include resolved image URLs
          const visibleResults = isStorefrontRequest(req) ? results.filter(hasProductImages) : results;
          const processedResults = visibleResults.map(withResolvedImageUrls);

          res.json(processedResults);
        });
      }
    );
  });
}

// Import products and categories from Excel
// Flexible column-name matching for the product Excel import.
const EXCEL_COLUMN_MAPPINGS = [
  { key: "tgno", names: ["Tgno", "TGNO", "TgNo", "tgno"] },
  {
    key: "stamp",
    names: [
      "Stamp", "STAMP", "stamp", "Stmp", "STMP", "stmp",
      "Purity", "PURITY", "purity", "Karat", "KARAT", "karat", "K", "k",
    ],
  },
  { key: "pc", names: ["PC", "Pc", "pc", "P.C", "P.C."] },
  { key: "gwt", names: ["Gwt", "GWT", "gwt", "G.WT", "G.W.T"] },
  { key: "nwt", names: ["N.wt", "N.WT", "N.W.T", "n.wt", "Nwt", "NWT"] },
  { key: "size", names: ["Size", "SIZE", "size"] },
  { key: "mrp", names: ["MRP", "mrp", "Mrp", "M.R.P", "M.R.P."] },
  {
    key: "itemName",
    names: ["Item Name", "ItemName", "ITEM NAME", "item name", "Item", "item"],
  },
];

// Map each required column to its index in the sheet's header row (case- and
// space-insensitive). Returns the index map and any columns that weren't found.
function resolveColumnIndices(headers) {
  const findColumn = (possibleNames) => {
    for (const name of possibleNames) {
      const index = headers.findIndex(
        (header) =>
          header &&
          header.toString().toLowerCase().trim() === name.toLowerCase().trim()
      );
      if (index !== -1) return index;
    }
    return -1;
  };

  const columnIndices = {};
  const missingColumns = [];
  for (const mapping of EXCEL_COLUMN_MAPPINGS) {
    const index = findColumn(mapping.names);
    if (index !== -1) {
      columnIndices[mapping.key] = index;
    } else {
      missingColumns.push(mapping.names[0]); // first name for the error message
    }
  }
  return { columnIndices, missingColumns };
}

// Group data rows by their Item Name (category). Rows missing an item name are
// recorded as errors. Returns { [categoryName]: productData[] }.
function groupRowsByCategory(dataRows, columnIndices, results) {
  const categoryGroups = {};
  for (let i = 0; i < dataRows.length; i++) {
    const row = dataRows[i];
    const rowNumber = i + 2; // Excel row number (1-based + header)
    try {
      const itemName = row[columnIndices.itemName];
      if (!itemName) {
        results.errors.push(`Row ${rowNumber}: Item Name is required`);
        continue;
      }
      if (!categoryGroups[itemName]) categoryGroups[itemName] = [];
      categoryGroups[itemName].push({ row, rowNumber, indices: columnIndices });
    } catch (error) {
      results.errors.push(`Row ${rowNumber}: ${error.message}`);
    }
  }
  return categoryGroups;
}

// Create/update each category and its products, accumulating counts and errors.
async function importCategoryGroups(categoryGroups, results) {
  for (const [categoryName, products] of Object.entries(categoryGroups)) {
    try {
      const existingCategory = await findOrCreateCategory(categoryName);
      const categoryId = existingCategory.id;
      if (existingCategory.isNew) {
        results.categoriesCreated++;
      } else {
        results.categoriesUpdated++;
      }

      for (const productData of products) {
        try {
          await createOrUpdateProduct(productData, categoryId);
          if (productData.isUpdated) {
            results.productsUpdated++;
          } else {
            results.productsCreated++;
          }
        } catch (error) {
          results.errors.push(`Row ${productData.rowNumber}: ${error.message}`);
        }
      }
    } catch (error) {
      results.errors.push(`Category "${categoryName}": ${error.message}`);
    }
  }
}

async function importFromExcel(req, res) {
  try {
    if (!req.file) {
      return res.status(400).json({ error: "Excel file is required" });
    }

    // Read the Excel file and convert the first sheet to row arrays.
    const workbook = xlsx.readFile(req.file.path);
    const worksheet = workbook.Sheets[workbook.SheetNames[0]];
    const data = xlsx.utils.sheet_to_json(worksheet, { header: 1 });

    if (data.length < 2) {
      return res
        .status(400)
        .json({ error: "Excel file is empty or has no data rows" });
    }

    const headers = data[0];
    const { columnIndices, missingColumns } = resolveColumnIndices(headers);

    if (missingColumns.length > 0) {
      return res.status(400).json({
        error: `Missing required columns: ${missingColumns.join(
          ", "
        )}. Available headers: ${headers.join(", ")}`,
      });
    }

    const results = {
      categoriesCreated: 0,
      categoriesUpdated: 0,
      productsCreated: 0,
      productsUpdated: 0,
      errors: [],
    };

    // Group rows by category (Item Name), then create/update each category and
    // its products, accumulating counts and per-row errors.
    const categoryGroups = groupRowsByCategory(
      data.slice(1),
      columnIndices,
      results
    );
    await importCategoryGroups(categoryGroups, results);

    // Clean up uploaded file
    if (fs.existsSync(req.file.path)) {
      fs.unlinkSync(req.file.path);
    }

    res.json({
      message: "Excel import completed successfully",
      results: results,
    });
  } catch (error) {
    // Clean up uploaded file on error
    if (req.file && fs.existsSync(req.file.path)) {
      fs.unlinkSync(req.file.path);
    }

    res.status(500).json({ error: "Failed to import Excel file" });
  }
}

// Find existing category or create new one
function findOrCreateCategory(name) {
  return new Promise((resolve, reject) => {
    // First, try to find existing category
    const findSql = "SELECT id FROM categories WHERE name = ?";
    db.query(findSql, [name], (err, results) => {
      if (err) {
        reject(err);
        return;
      }

      if (results.length > 0) {
        // Category exists, return it
        const categoryId = results[0].id;
        resolve({ id: categoryId, isNew: false });
      } else {
        // Category doesn't exist, create it
        const createSql = `
          INSERT INTO categories (name, status, created_at, updated_at) 
          VALUES (?, 'draft', NOW(), NOW())
        `;

        db.query(createSql, [name], (err, result) => {
          if (err) {
            reject(err);
          } else {
            const newCategoryId = result.insertId;
            resolve({ id: newCategoryId, isNew: true });
          }
        });
      }
    });
  });
}

// Create or update product based on SKU
function createOrUpdateProduct(productData, categoryId) {
  return new Promise((resolve, reject) => {
    const row = productData.row;
    const indices = productData.indices;
    const rowNumber = productData.rowNumber;

    // Extract product data according to new mapping
    const sku = row[indices.tgno] || "";
    const rawPurity = row[indices.stamp] || "";
    const pieces = parseInt(row[indices.pc]) || 0;
    const grossWeight = parseFloat(row[indices.gwt]) || 0;
    const netWeight = parseFloat(row[indices.nwt]) || 0;
    const size = row[indices.size] || "";
    const mrp = parseFloat(row[indices.mrp]) || 0;

    // Accept any stamp/purity value (no more ENUM restriction)
    const purity = rawPurity ? rawPurity.toString().trim() : "";

    // Enhanced debugging for purity/stamp field
    // Validate required fields
    if (!sku) {
      const errorMsg = "SKU (Tgno) is required";
      reject(new Error(errorMsg));
      return;
    }

    // Additional validation for data integrity
    if (pieces < 0) {
      const errorMsg = "Pieces cannot be negative";
      reject(new Error(errorMsg));
      return;
    }

    if (grossWeight < 0 || netWeight < 0) {
      const errorMsg = "Weight values cannot be negative";
      reject(new Error(errorMsg));
      return;
    }

    if (mrp < 0) {
      const errorMsg = "MRP cannot be negative";
      reject(new Error(errorMsg));
      return;
    }

    // First, check if product with this SKU already exists
    const checkSql = "SELECT id FROM products WHERE sku = ?";
    db.query(checkSql, [sku], (err, results) => {
      if (err) {
        reject(err);
        return;
      }

      if (results.length > 0) {
        // Product exists, update it
        const existingProductId = results[0].id;

        // NOTE: do NOT update `name` here. The Excel has no separate name
        // column (it was being set to the SKU), so re-importing the sheet used
        // to wipe out any product name an admin had set in the dashboard back
        // to the raw SKU. Leave the existing name untouched on update.
        const updateSql = `
          UPDATE products SET
            category_id = ?,
            purity = ?,
            pieces = ?,
            gross_weight = ?,
            net_weight = ?,
            size = ?,
            mark_amount = ?,
            stock_status = 'available',
            updated_at = NOW()
          WHERE sku = ?
        `;

        const updateValues = [
          categoryId,
          purity,
          pieces,
          grossWeight,
          netWeight,
          size,
          mrp,
          sku,
        ];
        db.query(updateSql, updateValues, (err, result) => {
          if (err) {
            reject(err);
          } else {
            productData.isUpdated = true;
            resolve(result);
          }
        });
      } else {
        // Product doesn't exist, create it
        const insertSql = `
          INSERT INTO products (
            name, sku, purity, pieces, gross_weight, net_weight, size, mark_amount,
            category_id, status, stock_status, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', 'available', NOW(), NOW())
        `;

        // Use SKU as product name since we don't have a separate product name field
        // Parameters: name, sku, purity, pieces, gross_weight, net_weight, size, mark_amount, category_id
        const insertValues = [
          sku,
          sku,
          purity,
          pieces,
          grossWeight,
          netWeight,
          size,
          mrp,
          categoryId,
        ];
        db.query(insertSql, insertValues, (err, result) => {
          if (err) {
            reject(err);
          } else {
            const newProductId = result.insertId;
            productData.isUpdated = false;
            resolve(result);
          }
        });
      }
    });
  });
}
function updateProductStockStatus(req, res) {
  const { id } = req.params;
  const { stock_status, notes } = req.body;

  if (
    !stock_status ||
    !["available", "out_of_stock", "reserved"].includes(stock_status)
  ) {
    return res
      .status(400)
      .json({
        error:
          "Valid stock_status is required (available, out_of_stock, reserved)",
      });
  }

  // Get current stock status for history tracking
  productModel.getProductStockStatus(id, (err, stockResult) => {
    if (err) {
      return res.status(500).json({ error: err.message });
    }

    if (stockResult.length === 0) {
      return res.status(404).json({ error: "Product not found" });
    }

    const previousStatus = stockResult[0].stock_status;

    // Update stock status
    productModel.updateProductStockStatus(id, stock_status, (err) => {
      if (err) {
        return res.status(500).json({ error: err.message });
      }

      // Record stock history
      const historyData = {
        product_id: parseInt(id),
        action: stock_status === "available" ? "released" : "reserved",
        quantity: 1,
        user_id: req.user.id,
        previous_status: previousStatus,
        new_status: stock_status,
        notes: notes || `Stock status manually updated to ${stock_status}`,
      };

      productModel.recordStockHistory(historyData, (historyErr) => {
        if (historyErr) {
          // Don't fail the request if history recording fails
        }

        // Broadcast so both storefront apps reflect the admin's change live
        // (item disappears when marked out_of_stock/reserved, reappears when
        // set back to available).
        socketService.notifyProductUpdate(
          { id: parseInt(id), stock_status },
          "stock-updated"
        );

        res.json({
          message: "Product stock status updated successfully",
          product_id: id,
          previous_status: previousStatus,
          new_status: stock_status,
        });
      });
    });
  });
}

module.exports = {
  createProduct,
  getAllProducts,
  getProductBySku,
  getProductById,
  getProductPage,
  updateProduct,
  deleteProduct,
  uploadProductImages,
  getProductImages,
  deleteProductImage,
  getProductsByCategory,
  importFromExcel,
  updateProductStockStatus,
};
