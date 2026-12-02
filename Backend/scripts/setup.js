const { db } = require("../config/db");
const bcrypt = require("bcrypt");

// Create database if it doesn't exist
async function createDatabase() {
  const mysql = require("mysql2");
  require("dotenv").config();

  // Create connection without specifying database
  const connection = mysql.createConnection({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    charset: "utf8mb4",
  });

  return new Promise((resolve, reject) => {
    const dbName = process.env.DB_NAME || "amrutjewels";

    connection.connect((err) => {
      if (err) {
        reject(err);
        return;
      }

      // Create database
      connection.query(
        `CREATE DATABASE IF NOT EXISTS \`${dbName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`,
        (err) => {
          if (err) {
            connection.end();
            reject(err);
            return;
          }

          connection.end();
          resolve();
        }
      );
    });
  });
}

async function createTablesAndAdmin() {
  // Step 0: Create database if it doesn't exist
  await createDatabase();

  // Table definitions in order of dependencies - Only essential tables for jewelry business
  const tableDefinitions = [
    {
      name: "users",
      sql: `CREATE TABLE IF NOT EXISTS users (
        id INT AUTO_INCREMENT PRIMARY KEY,
        type ENUM('admin', 'business', 'consumer') NOT NULL,
        name VARCHAR(255) NOT NULL,
        email VARCHAR(255) NOT NULL UNIQUE,
        password VARCHAR(255) NOT NULL,
        image VARCHAR(255),
        phone_number VARCHAR(20),
        address_line1 VARCHAR(255),
        address_line2 VARCHAR(255),
        landmark VARCHAR(255),
        state VARCHAR(100),
        city VARCHAR(100),
        country VARCHAR(100),
        gst_number VARCHAR(20),
        pan_number VARCHAR(20),
        business_name VARCHAR(255),
        status ENUM('pending', 'approved', 'rejected', 'denied') DEFAULT 'pending',
        remarks VARCHAR(255),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      )`,
    },
    {
      name: "categories",
      sql: `CREATE TABLE IF NOT EXISTS categories (
        id INT AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        icon VARCHAR(255),
        description TEXT,
        status ENUM('draft', 'active') DEFAULT 'draft',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      )`,
    },
    {
      name: "login_requests",
      sql: `CREATE TABLE IF NOT EXISTS login_requests (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL,
        category_ids TEXT NOT NULL,
        status ENUM('pending', 'approved', 'logged_in', 'logged_out', 'expired', 'rejected') DEFAULT 'pending',
        remarks TEXT,
        admin_remarks TEXT,
        session_time_minutes INT DEFAULT 30,
        session_start_time DATETIME NULL,
        session_end_time DATETIME NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      )`,
    },
    {
      name: "products",
      sql: `CREATE TABLE IF NOT EXISTS products (
        id INT AUTO_INCREMENT PRIMARY KEY,
        category_id INT,
        name VARCHAR(255) NOT NULL,
        image TEXT,
        net_weight DECIMAL(10,2),
        gross_weight DECIMAL(10,2),
        size VARCHAR(100),
        pieces INT DEFAULT 1,
        attributes TEXT,
        sku VARCHAR(100) UNIQUE,
        purity VARCHAR(255), -- Accepts any stamp value (MG916, 18K, 20K, etc.)
        mark_amount DECIMAL(10,2) DEFAULT 0,
        status ENUM('draft', 'active') DEFAULT 'draft',
        stock_status ENUM('available', 'out_of_stock', 'reserved') DEFAULT 'available',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE SET NULL
      )`,
    },
    {
      name: "orders",
      sql: `CREATE TABLE IF NOT EXISTS orders (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL,
        product_id INT NOT NULL,
        quantity INT NOT NULL DEFAULT 1,
        total_amount DECIMAL(10,2) NOT NULL,
        status ENUM('pending', 'approved', 'processing', 'shipped', 'delivered', 'cancelled') DEFAULT 'pending',
        remark TEXT,
        courier_company VARCHAR(255),
        payment_status ENUM('pending', 'paid', 'failed', 'refunded') DEFAULT 'pending',
        payment_method VARCHAR(50),
        razorpay_order_id VARCHAR(100),
        razorpay_payment_id VARCHAR(100),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
      )`,
    },
    {
      name: "app_settings",
      sql: `CREATE TABLE IF NOT EXISTS app_settings (
        id INT AUTO_INCREMENT PRIMARY KEY,
        setting_key VARCHAR(100) NOT NULL UNIQUE,
        setting_value VARCHAR(255),
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      )`,
    },
    {
      name: "cart_items",
      sql: `CREATE TABLE IF NOT EXISTS cart_items (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL,
        product_id INT NOT NULL,
        quantity INT NOT NULL DEFAULT 1,
        status ENUM('pending', 'removed') DEFAULT 'pending',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
        UNIQUE KEY unique_user_product (user_id, product_id)
      )`,
    },
    {
      name: "product_stock_history",
      sql: `CREATE TABLE IF NOT EXISTS product_stock_history (
        id INT AUTO_INCREMENT PRIMARY KEY,
        product_id INT NOT NULL,
        action ENUM('ordered', 'cancelled', 'returned', 'reserved', 'released') NOT NULL,
        quantity INT NOT NULL DEFAULT 1,
        order_id INT NULL,
        user_id INT NULL,
        previous_status ENUM('available', 'out_of_stock', 'reserved') NOT NULL,
        new_status ENUM('available', 'out_of_stock', 'reserved') NOT NULL,
        notes TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
        FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE SET NULL,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
      )`,
    },
    {
      name: "notifications",
      sql: `CREATE TABLE IF NOT EXISTS notifications (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NULL,
        title VARCHAR(255) NOT NULL,
        body TEXT NOT NULL,
        type VARCHAR(50) DEFAULT 'general',
        data JSON,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
      )`,
    },
    {
      name: "user_notifications",
      sql: `CREATE TABLE IF NOT EXISTS user_notifications (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL,
        notification_id INT NOT NULL,
        read_at TIMESTAMP NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (notification_id) REFERENCES notifications(id) ON DELETE CASCADE,
        UNIQUE KEY unique_user_notification (user_id, notification_id)
      )`,
    },
    {
      name: "notification_tokens",
      sql: `CREATE TABLE IF NOT EXISTS notification_tokens (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NULL,
        token TEXT NOT NULL,
        device_type VARCHAR(50) DEFAULT 'web',
        active BOOLEAN DEFAULT TRUE,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        UNIQUE KEY unique_token (token(255))
      )`,
    },
    {
      name: "sliders",
      sql: `CREATE TABLE IF NOT EXISTS sliders (
        id INT AUTO_INCREMENT PRIMARY KEY,
        title VARCHAR(255),
        image_url VARCHAR(500) NOT NULL,
        category_id INT,
        priority INT DEFAULT 0,
        is_active BOOLEAN DEFAULT TRUE,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE SET NULL
      )`,
    },
    {
      name: "media_gallery",
      sql: `CREATE TABLE IF NOT EXISTS media_gallery (
        id INT AUTO_INCREMENT PRIMARY KEY,
        title VARCHAR(255),
        description TEXT,
        file_url VARCHAR(500) NOT NULL,
        file_type ENUM('image', 'video', 'document') NOT NULL,
        category VARCHAR(100),
        tags TEXT,
        is_active BOOLEAN DEFAULT TRUE,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      )`,
    },
  ];

  // Each step is independent and self-healing: a failure in one table/step is
  // logged but never aborts the rest, so a single bad statement can't leave the
  // schema half-created (e.g. app_settings missing). Safe to run on every boot.
  // Step 1: Create tables in dependency order
  for (const tableDef of tableDefinitions) {
    try {
      await executeQuery(tableDef.sql, `${tableDef.name} table ensured`);
    } catch (error) {
      console.error(`[setup] Failed to ensure table "${tableDef.name}":`, error.message);
    }
  }

  // Step 2: Create default admin user
  try {
    await createDefaultAdmin();
  } catch (error) {
    console.error("[setup] createDefaultAdmin failed:", error.message);
  }

  // Step 3: Create indexes for better performance
  try {
    await createIndexes();
  } catch (error) {
    console.error("[setup] createIndexes failed:", error.message);
  }

  // Step 4: Update existing tables with new fields / run migrations
  try {
    await updateExistingTables();
  } catch (error) {
    console.error("[setup] updateExistingTables failed:", error.message);
  }
}

// Helper function to execute queries with proper error handling
async function executeQuery(sql, successMessage) {
  return new Promise((resolve, reject) => {
    db.query(sql, (err) => {
      if (err) {
        reject(err);
      } else {
        resolve();
      }
    });
  });
}

// Create default admin user
async function createDefaultAdmin() {
  const checkAdmin = `SELECT * FROM users WHERE email = 'Admin@admin.com'`;

  return new Promise((resolve, reject) => {
    db.query(checkAdmin, async (err, results) => {
      if (err) {
        reject(err);
        return;
      }

      if (results.length === 0) {
        try {
          const hashedPassword = await bcrypt.hash("Admin@123", 10);
          const insertAdmin = `INSERT INTO users (type, name, email, password, status) VALUES ('admin', 'Admin', 'Admin@admin.com', ?, 'approved')`;

          db.query(insertAdmin, [hashedPassword], (err) => {
            if (err) {
              reject(err);
            } else {
              resolve();
            }
          });
        } catch (hashError) {
          reject(hashError);
        }
      } else {
        resolve();
      }
    });
  });
}

// Create performance indexes
async function createIndexes() {
  const indexes = [
    {
      name: "users_email_idx",
      sql: "CREATE INDEX users_email_idx ON users(email)",
    },
    {
      name: "users_type_status_idx",
      sql: "CREATE INDEX users_type_status_idx ON users(type, status)",
    },
    {
      name: "categories_status_idx",
      sql: "CREATE INDEX categories_status_idx ON categories(status)",
    },
    {
      name: "login_requests_user_status_idx",
      sql: "CREATE INDEX login_requests_user_status_idx ON login_requests(user_id, status)",
    },
    {
      name: "products_category_status_idx",
      sql: "CREATE INDEX products_category_status_idx ON products(category_id, status)",
    },
    {
      name: "products_sku_idx",
      sql: "CREATE INDEX products_sku_idx ON products(sku)",
    },
    {
      name: "orders_user_status_idx",
      sql: "CREATE INDEX orders_user_status_idx ON orders(user_id, status)",
    },
    {
      name: "cart_items_user_status_idx",
      sql: "CREATE INDEX cart_items_user_status_idx ON cart_items(user_id, status)",
    },
    {
      name: "cart_items_product_idx",
      sql: "CREATE INDEX cart_items_product_idx ON cart_items(product_id)",
    },
    {
      name: "product_stock_history_product_idx",
      sql: "CREATE INDEX product_stock_history_product_idx ON product_stock_history(product_id)",
    },
    {
      name: "product_stock_history_action_idx",
      sql: "CREATE INDEX product_stock_history_action_idx ON product_stock_history(action)",
    },
    {
      name: "notifications_type_idx",
      sql: "CREATE INDEX notifications_type_idx ON notifications(type)",
    },
    {
      name: "notification_tokens_user_active_idx",
      sql: "CREATE INDEX notification_tokens_user_active_idx ON notification_tokens(user_id, active)",
    },
  ];

  for (const index of indexes) {
    try {
      // Check if index already exists before creating
      const checkIndexSql = `SHOW INDEX FROM ${
        index.table || getTableNameFromIndex(index.name)
      } WHERE Key_name = '${index.name}'`;

      const indexExists = await new Promise((resolve, reject) => {
        db.query(checkIndexSql, (err, results) => {
          if (err) {
            // If table doesn't exist or other error, assume index doesn't exist
            resolve(false);
          } else {
            resolve(results.length > 0);
          }
        });
      });

      if (!indexExists) {
        await executeQuery(index.sql, `Index ${index.name} created`);
      } else {
        }
    } catch (error) {
      // Index creation failed, log and continue
      }
  }
}

// Helper function to extract table name from index name
function getTableNameFromIndex(indexName) {
  const tableMap = {
    users_email_idx: "users",
    users_type_status_idx: "users",
    categories_status_idx: "categories",
    login_requests_user_status_idx: "login_requests",
    products_category_status_idx: "products",
    products_sku_idx: "products",
    orders_user_status_idx: "orders",
    cart_items_user_status_idx: "cart_items",
    cart_items_product_idx: "cart_items",
    product_stock_history_product_idx: "product_stock_history",
    product_stock_history_action_idx: "product_stock_history",
    notifications_type_idx: "notifications",
    notification_tokens_user_active_idx: "notification_tokens",
  };
  return tableMap[indexName] || "users"; // fallback to users
}

// Does a column exist on a table? Resolves false on any error (table missing etc).
function columnExists(table, column) {
  return new Promise((resolve) => {
    db.query(`SHOW COLUMNS FROM \`${table}\` LIKE ?`, [column], (err, results) => {
      resolve(!err && results && results.length > 0);
    });
  });
}

// Run one migration step in isolation — a failure is logged and skipped, never
// aborts the other steps. This guarantees e.g. the categories icon migration
// still runs even if an earlier ALTER fails.
async function safeStep(label, fn) {
  try {
    await fn();
  } catch (error) {
    console.error(`[setup] migration step "${label}" failed:`, error.message);
  }
}

// Update existing tables with new fields / run migrations. Each step is
// independent and idempotent, safe to run on every boot.
async function updateExistingTables() {
  await safeStep("products.image", async () => {
    const [[column]] = await db.promise().query("SHOW COLUMNS FROM products LIKE 'image'");
    if (column && /^(?:var)?char\(|^tinytext$/i.test(column.Type)) {
      await executeQuery("ALTER TABLE products MODIFY COLUMN image TEXT",
        "products.image widened for image arrays");
    }

    const [tables] = await db.promise().query("SHOW TABLES LIKE 'erp_imported_products'");
    if (tables.length) {
      await db.promise().query(`
        UPDATE products p JOIN erp_imported_products ep ON ep.product_id = p.id
        SET p.image = CASE WHEN p.image IS NULL OR p.image = '' THEN JSON_ARRAY() ELSE JSON_ARRAY(p.image) END,
          p.updated_at = p.updated_at
        WHERE p.image IS NULL OR JSON_VALID(p.image) = 0`);
    }
  });

  // products.stock_status
  await safeStep("products.stock_status", async () => {
    if (!(await columnExists("products", "stock_status"))) {
      await executeQuery(
        "ALTER TABLE products ADD COLUMN stock_status ENUM('available', 'out_of_stock', 'reserved') DEFAULT 'available' AFTER status",
        "stock_status field added to products table"
      );
      await executeQuery(
        "UPDATE products SET stock_status = 'available' WHERE stock_status IS NULL",
        "Existing products updated with available stock status"
      );
    }
  });

  // users.type widened for D2C consumers (MODIFY is idempotent)
  await safeStep("users.type", async () => {
    await executeQuery(
      "ALTER TABLE users MODIFY COLUMN type ENUM('admin', 'business', 'consumer') NOT NULL",
      "users.type widened to include 'consumer'"
    );
  });

  // users.pin (address PIN/postal code) so Edit Profile can save/load it
  await safeStep("users.pin", async () => {
    if (!(await columnExists("users", "pin"))) {
      await executeQuery(
        "ALTER TABLE users ADD COLUMN pin VARCHAR(20) AFTER city",
        "users.pin column added"
      );
    }
  });

  // orders payment columns (D2C Razorpay flow)
  await safeStep("orders.payment_columns", async () => {
    if (!(await columnExists("orders", "payment_status"))) {
      await executeQuery(
        "ALTER TABLE orders " +
          "ADD COLUMN payment_status ENUM('pending','paid','failed','refunded') DEFAULT 'pending' AFTER courier_company, " +
          "ADD COLUMN payment_method VARCHAR(50) AFTER payment_status, " +
          "ADD COLUMN razorpay_order_id VARCHAR(100) AFTER payment_method, " +
          "ADD COLUMN razorpay_payment_id VARCHAR(100) AFTER razorpay_order_id",
        "payment columns added to orders table"
      );
    }
  });

  // categories image -> icon (idempotent)
  await safeStep("categories.image->icon", async () => {
    const hasIcon = await columnExists("categories", "icon");
    const hasImage = await columnExists("categories", "image");
    if (!hasIcon && hasImage) {
      await executeQuery(
        "ALTER TABLE categories CHANGE image icon VARCHAR(255)",
        "categories.image renamed to icon"
      );
    } else if (!hasIcon && !hasImage) {
      await executeQuery(
        "ALTER TABLE categories ADD COLUMN icon VARCHAR(255)",
        "categories.icon column added"
      );
    }
  });

  // seed default pricing settings (INSERT IGNORE keeps admin-set values)
  await safeStep("seed.app_settings", async () => {
    await executeQuery(
      "INSERT IGNORE INTO app_settings (setting_key, setting_value) VALUES " +
        "('gold_rate', '0'), ('making_charge_percent', '0')",
      "default pricing settings seeded"
    );
  });
}

// Export the main function
module.exports = createTablesAndAdmin;

// If this file is run directly, execute the setup
if (require.main === module) {
  createTablesAndAdmin()
    .then(() => {
      process.exit(0);
    })
    .catch((error) => {
      process.exit(1);
    });
}
