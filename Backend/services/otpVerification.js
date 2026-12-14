// Server-side OTP verification for phone logins.
//
// The apps verify the SMS code with the MSG91 OTP widget, which returns a JWT
// "access-token" on success. The backend must NOT trust a bare phone number:
// it re-checks that access-token with MSG91 (using the account Auth Key, which
// never leaves the server) and makes sure the token belongs to the phone number
// that is logging in.
//
// Environment:
//   MSG91_AUTH_KEY      (required) MSG91 account Auth Key.
//   MSG91_VERIFY_TOKEN_URL  optional override of the verify endpoint.
//   REVIEW_PHONE_NUMBER / REVIEW_OTP_CODE  store-reviewer demo login
//                       (defaults 7600046416 / 123456, same as the apps).

const axios = require("axios");

const VERIFY_URL =
  process.env.MSG91_VERIFY_TOKEN_URL ||
  "https://control.msg91.com/api/v5/widget/verifyAccessToken";

const REVIEW_PHONE_NUMBER = process.env.REVIEW_PHONE_NUMBER || "7600046416";
const REVIEW_OTP_CODE = process.env.REVIEW_OTP_CODE || "123456";

const last10 = (v) => String(v || "").replace(/\D/g, "").slice(-10);

function isReviewPhone(phone) {
  return last10(phone) === last10(REVIEW_PHONE_NUMBER);
}

// Collect every phone-like value (10+ digits) anywhere in the MSG91 response,
// so we do not depend on the exact field name MSG91 uses for the number.
function phonesIn(value, out = []) {
  if (value == null) return out;
  if (typeof value === "string" || typeof value === "number") {
    const digits = String(value).replace(/\D/g, "");
    if (digits.length >= 10 && digits.length <= 15) out.push(digits.slice(-10));
    return out;
  }
  if (typeof value === "object") {
    for (const v of Object.values(value)) phonesIn(v, out);
  }
  return out;
}

// Returns { ok: true } or { ok: false, status, error }.
async function verifyPhoneLogin({ phoneNumber, accessToken, reviewCode }) {
  if (isReviewPhone(phoneNumber)) {
    if (reviewCode && String(reviewCode) === REVIEW_OTP_CODE) return { ok: true };
    return { ok: false, status: 401, error: "Invalid OTP" };
  }

  if (!accessToken || typeof accessToken !== "string") {
    return { ok: false, status: 401, error: "OTP verification required" };
  }

  const authkey = process.env.MSG91_AUTH_KEY;
  if (!authkey) {
    console.error("[otp] MSG91_AUTH_KEY is not set — refusing phone login");
    return { ok: false, status: 503, error: "Login is temporarily unavailable" };
  }

  let data;
  try {
    const resp = await axios.post(
      VERIFY_URL,
      { authkey, "access-token": accessToken },
      { headers: { "Content-Type": "application/json", Accept: "application/json" }, timeout: 10000 }
    );
    data = resp.data;
  } catch (err) {
    console.error("[otp] MSG91 verifyAccessToken failed:", err.response?.status, JSON.stringify(err.response?.data || err.message));
    return { ok: false, status: 401, error: "OTP verification failed" };
  }

  if (!data || String(data.type).toLowerCase() !== "success") {
    console.warn("[otp] MSG91 rejected access-token:", JSON.stringify(data));
    return { ok: false, status: 401, error: "OTP verification failed" };
  }

  // The token must belong to the number that is logging in, otherwise someone
  // could verify their own phone and then claim another user's number.
  const phones = phonesIn(data);
  if (phones.length === 0) {
    console.error("[otp] MSG91 success response contained no phone number:", JSON.stringify(data));
    return { ok: false, status: 401, error: "OTP verification failed" };
  }
  if (!phones.includes(last10(phoneNumber))) {
    console.warn("[otp] access-token phone mismatch");
    return { ok: false, status: 401, error: "OTP does not match this phone number" };
  }

  return { ok: true };
}

module.exports = { verifyPhoneLogin, isReviewPhone, REVIEW_PHONE_NUMBER };
