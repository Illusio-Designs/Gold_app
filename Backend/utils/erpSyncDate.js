function asWallClock(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(value)) return NaN;
  const timestamp = Date.parse(value.replace(" ", "T") + "Z");
  return formatWallClock(timestamp) === value ? timestamp : NaN;
}

function formatWallClock(timestamp) {
  return Number.isFinite(timestamp)
    ? new Date(timestamp).toISOString().slice(0, 19).replace("T", " ")
    : "";
}

function erpWallClock(timestamp, timeZone) {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
  }).format(timestamp);
}

function readVendorDate(value, timeZone) {
  if (typeof value !== "string") return "";
  const plain = value.trim().replace("T", " ");
  const seconds = plain.match(/^(\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2})(?:\.\d+)?$/)?.[1];
  if (seconds && Number.isFinite(asWallClock(seconds))) return seconds;

  const microsoft = value.match(/^\/Date\((-?\d+)(?:[+-]\d{4})?\)\/$/);
  const timestamp = microsoft ? Number(microsoft[1]) : Date.parse(value);
  return Math.abs(timestamp) <= 8.64e15 && (microsoft || /(?:Z|[+-]\d{2}:?\d{2})$/i.test(value))
    ? erpWallClock(timestamp, timeZone)
    : "";
}

module.exports = { asWallClock, formatWallClock, erpWallClock, readVendorDate };
