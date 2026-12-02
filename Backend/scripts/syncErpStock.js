const { db } = require("../config/db");
const { checkErpConnection, syncStock } = require("../services/erpStockImport");

const checkOnly = process.argv.includes("--check");
const task = checkOnly ? checkErpConnection : syncStock;

task().then((stats) => {
  if (checkOnly) console.log("ERP connection verified.");
  else console.log("ERP stock import complete", stats);
}).catch((error) => {
  console.error(checkOnly ? "ERP connection check failed:" : "ERP stock import failed:", error.code || error.message);
  process.exitCode = 1;
}).finally(() => db.promise().end());
