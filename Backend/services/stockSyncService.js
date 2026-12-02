// Server-side client for the RG jewellery ERP.

const http = require("http");
const https = require("https");
const { URL } = require("url");
const { getErpSettings } = require("./erpSettingsService");

// Minimal POST-JSON helper over Node's http/https. Resolves { status, data }.
function postJson(urlStr, headers, bodyObj, timeoutMs) {
  return new Promise((resolve, reject) => {
    let u;
    try {
      u = new URL(urlStr);
    } catch (e) {
      return reject(new Error("Invalid ERP URL"));
    }
    if (!["http:", "https:"].includes(u.protocol)) {
      return reject(new Error("Unsupported ERP URL protocol"));
    }
    const lib = u.protocol === "https:" ? https : http;
    const payload = Buffer.from(JSON.stringify(bodyObj));
    const req = lib.request(
      {
        protocol: u.protocol,
        hostname: u.hostname,
        port: u.port || (u.protocol === "https:" ? 443 : 80),
        path: (u.pathname || "/") + (u.search || ""),
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Content-Length": payload.length,
          ...headers,
        },
      },
      (res) => {
        let data = "";
        res.on("error", reject);
        res.setEncoding("utf8");
        res.on("data", (c) => (data += c));
        res.on("end", () => {
          let parsed = null;
          try {
            parsed = data ? JSON.parse(data) : null;
          } catch (e) {
            parsed = data; // non-JSON body — hand back the raw string
          }
          resolve({ status: res.statusCode, data: parsed });
        });
      }
    );
    req.setTimeout(timeoutMs || 60000, () => {
      req.destroy(Object.assign(new Error("timeout"), { code: "ETIMEDOUT" }));
    });
    req.on("error", reject);
    req.write(payload);
    req.end();
  });
}

// GET a binary resource (e.g. a product image) from the ERP. Resolves
// { status, buffer, contentType }. Throws on network/timeout errors.
function getBinary(urlStr, timeoutMs) {
  return new Promise((resolve, reject) => {
    let u;
    try {
      u = new URL(urlStr);
    } catch (e) {
      return reject(new Error("Invalid URL"));
    }
    if (!["http:", "https:"].includes(u.protocol)) {
      return reject(new Error("Unsupported ERP URL protocol"));
    }
    const lib = u.protocol === "https:" ? https : http;
    const req = lib.request(
      {
        protocol: u.protocol,
        hostname: u.hostname,
        port: u.port || (u.protocol === "https:" ? 443 : 80),
        path: (u.pathname || "/") + (u.search || ""),
        method: "GET",
      },
      (res) => {
        if (res.statusCode >= 400) {
          res.resume();
          return reject(Object.assign(new Error("HTTP " + res.statusCode), { status: res.statusCode }));
        }
        const chunks = [];
        let bytes = 0;
        res.on("data", (chunk) => {
          bytes += chunk.length;
          if (bytes > 20 * 1024 * 1024) {
            req.destroy(new Error("ERP image exceeds 20 MB download limit."));
            return;
          }
          chunks.push(chunk);
        });
        res.on("end", () =>
          resolve({
            status: res.statusCode,
            buffer: Buffer.concat(chunks),
            contentType: res.headers["content-type"] || "image/jpeg",
          })
        );
      }
    );
    req.setTimeout(timeoutMs || 30000, () => {
      req.destroy(Object.assign(new Error("timeout"), { code: "ETIMEDOUT" }));
    });
    req.on("error", reject);
    req.end();
  });
}

// Resolve a relative ERP image path to a full URL. Uses RG_IMAGE_BASE_URL when
// set (in case images are served from a different host/port than the API),
// otherwise the same host as the stock API.
async function resolveImageUrl(imgPath) {
  const { apiUrl, imageBaseUrl: imgBase } = await getErpSettings();
  let origin;
  if (imgBase) {
    origin = String(imgBase).replace(/\/+$/, "");
  } else {
    const base = new URL(apiUrl);
    origin = `${base.protocol}//${base.host}`;
  }
  // The ERP stock feed's imageurl and Images entries point to TagImage.
  const fileName = String(imgPath || "").split("/").pop() || "";
  const clean = fileName ? `Images/TagImage/${fileName}` : "";
  return `${origin}/${clean}`;
}

// Fetch a product image from the ERP by its relative path (e.g.
// "Images/TagImage/xxxx.Jpg").
async function fetchErpImage(imgPath) {
  return getBinary(await resolveImageUrl(imgPath), 30000);
}

async function fetchStockChanges(lastSyncDate, { apiUrl, apiKey, companyId }) {
  if (!apiUrl?.trim() || !apiKey?.trim()) {
    throw new Error("Configure the ERP API URL and key in Settings.");
  }
  if (!Number.isInteger(Number(companyId)) || Number(companyId) < 1) {
    throw new Error("Configure a valid ERP company ID in Settings.");
  }

  // The vendor expects the key both as a header and in the body.
  return postJson(
    apiUrl,
    { APIKey: apiKey },
    { APIKey: apiKey, CompanyID: Number(companyId), LastSyncDate: lastSyncDate },
    60000
  );
}

module.exports = {
  fetchStockChanges,
  fetchErpImage,
};
