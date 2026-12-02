const assert = require("node:assert/strict");
const http = require("node:http");
const { once } = require("node:events");
const { test } = require("node:test");
const { config } = require("../config/environment");
const { withProductImages } = require("../utils/productImages");

test("ERP connection check and incremental stock import", async (t) => {
  t.mock.method(Date, "now", () => Date.parse("2026-08-01T00:00:00Z"));

  const initialDate = "2026-07-28 09:00:00";
  const updateDate = "2026-07-28 10:00:00";
  const legacyPhoto = "manual-photo.webp";
  const row = {
    TagNo: "ERP-1", TagID: 1, ItemGroupID: 2, GroupName: "Rings",
    ItemName: "18K Ring", IsStock: true, lastupdatedate: updateDate, HasTagImage: true,
    imageurl: "/Images/TagImage/first.Jpg",
    Images: ["/Images/TagImage/first.jpg", "/Images/TagImage/second.jpg", "/other/first.jpg"],
  };

  let responseRows = [];
  let responseStatus = 200;
  const requests = [];
  const server = http.createServer(async (req, res) => {
    let body = "";
    for await (const chunk of req) body += chunk;
    requests.push({ method: req.method, key: req.headers.apikey, body: JSON.parse(body) });
    res.writeHead(responseStatus, { "Content-Type": "application/json", Connection: "close" });
    res.end(JSON.stringify({ lstresult: responseRows }));
  });
  server.listen(0, "127.0.0.1");
  t.after(() => new Promise((resolve) => server.close(resolve)));
  await once(server, "listening");

  Object.assign(config.ERP, {
    STOCK_API_URL: `http://127.0.0.1:${server.address().port}/stock`,
    API_KEY: "test-key",
    COMPANY_ID: 7,
    INITIAL_SYNC_DATE: initialDate,
    TIME_ZONE: "Asia/Kolkata",
  });

  let checkpoint;
  let pendingCheckpoint;
  let failCommit = false;
  const events = [];
  const connection = {
    async query(statement, params) {
      const sql = statement.trim();
      events.push({ sql, params });
      if (sql.startsWith("SELECT GET_LOCK")) return [[{ acquired: 1 }]];
      if (sql.includes("FROM erp_connection_settings")) return [[]];
      if (sql.startsWith("SELECT last_sync_date")) return [checkpoint ? [{ last_sync_date: checkpoint }] : []];
      if (sql.includes("WHERE ep.company_id = ? AND p.image LIKE")) return [[]];
      if (sql.startsWith("SELECT p.id, p.image")) {
        return [[{ id: 10, image: legacyPhoto, stock_status: "available", withdrawn_by_erp: false }]];
      }
      if (sql.startsWith("SELECT id FROM products")) return [[{ id: 10 }]];
      if (sql.startsWith("SELECT category_id")) return [[{ category_id: 3 }]];
      if (sql.startsWith("INSERT INTO erp_stock_sync_state")) pendingCheckpoint = params[1];
      return [[]];
    },
    async beginTransaction() {
      events.push({ sql: "BEGIN" });
    },
    async commit() {
      if (failCommit) throw new Error("Simulated commit failure");
      if (pendingCheckpoint) checkpoint = pendingCheckpoint;
      pendingCheckpoint = undefined;
      events.push({ sql: "COMMIT" });
    },
    async rollback() {
      pendingCheckpoint = undefined;
      events.push({ sql: "ROLLBACK" });
    },
    release() {
      events.push({ sql: "RELEASE" });
    },
  };

  const dbPath = require.resolve("../config/db");
  require.cache[dbPath] = {
    exports: { db: { promise: () => ({ query: connection.query, getConnection: async () => connection }) } },
  };
  const imageStorage = require("../services/erpImageStorage");
  t.mock.method(imageStorage, "storeErpImages", async (urls) =>
    urls.map((_, index) => `erp-${String(index).padStart(32, "0")}.webp`));
  const { checkErpConnection, syncStock } = require("../services/erpStockImport");

  await checkErpConnection();
  assert.equal(requests[0].body.LastSyncDate, "2026-08-01 05:30:00");
  assert.ok(events.every(({ sql }) => sql.startsWith("SELECT")));
  responseStatus = 401;
  await assert.rejects(checkErpConnection(), /HTTP 401/);
  responseStatus = 200;

  responseRows = [row];
  const result = await syncStock();
  assert.deepEqual(requests[2], {
    method: "POST", key: "test-key",
    body: { APIKey: "test-key", CompanyID: 7, LastSyncDate: initialDate },
  });
  assert.equal(result.updated, 1);
  assert.equal(checkpoint, updateDate);
  const update = events.find(({ sql }) => sql.startsWith("UPDATE products SET"));
  const savedImages = JSON.parse(update.params[2]);
  assert.deepEqual(savedImages, [
    "erp-00000000000000000000000000000000.webp",
    "erp-00000000000000000000000000000001.webp",
    legacyPhoto,
  ]);
  assert.deepEqual(withProductImages({ image: update.params[2] }), { image: savedImages[0], images: savedImages });

  events.length = 0;
  responseRows = [];
  const empty = await syncStock();
  assert.equal(requests[3].body.LastSyncDate, "2026-07-28 09:59:59");
  assert.equal(empty.received, 0);
  assert.equal(checkpoint, updateDate);
  assert.ok(events.every(({ sql }) => !/^(UPDATE|INSERT|BEGIN)/.test(sql)));

  events.length = 0;
  responseRows = [{ ...row, IsStock: false, lastupdatedate: "2026-07-28 11:00:00" }];
  failCommit = true;
  await assert.rejects(syncStock(), /Simulated commit failure/);
  assert.equal(checkpoint, updateDate);
  assert.equal(events.find(({ sql }) => sql.startsWith("UPDATE products SET")).params[10], "out_of_stock");
  assert.ok(events.some(({ sql }) => sql === "ROLLBACK"));
  assert.equal(events.at(-1).sql, "RELEASE");
  assert.ok(events.every(({ sql }) => !sql.includes("SELECT p.id FROM products")));
});
