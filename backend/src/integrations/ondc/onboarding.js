import {
  createDecipheriv,
  createPrivateKey,
  createPublicKey,
  diffieHellman,
  sign as cryptoSign,
} from "node:crypto";
import { env } from "../../config/env.js";
import { ondcConfig } from "./config.js";

const ed25519Pkcs8Prefix = Buffer.from("302e020100300506032b657004220420", "hex");
const x25519Pkcs8Prefix = Buffer.from("302e020100300506032b656e04220420", "hex");
const registryEncryptionKeys = {
  preprod: "MCowBQYDK2VuAyEARa/WcMCzNQp4DWjvTI4DK7vHL6EdaHqN4GjFIu9wxxM=",
  prod: "MCowBQYDK2VuAyEAwASk2D4O3p/tuD8f9sNQAQlwOU2w3DAumcOK9qHCFwI=",
};

function loadEd25519PrivateKey(encoded) {
  if (!encoded) return null;
  if (encoded.includes("BEGIN PRIVATE KEY")) return createPrivateKey(encoded.replace(/\\n/g, "\n"));
  const raw = Buffer.from(encoded, "base64");
  if (raw.length === 32) return createPrivateKey({ key: Buffer.concat([ed25519Pkcs8Prefix, raw]), format: "der", type: "pkcs8" });
  if (raw.length === 64) return createPrivateKey({ key: Buffer.concat([ed25519Pkcs8Prefix, raw.subarray(0, 32)]), format: "der", type: "pkcs8" });
  return createPrivateKey({ key: raw, format: "der", type: "pkcs8" });
}

function loadX25519PrivateKey(encoded) {
  if (!encoded) return null;
  if (encoded.includes("BEGIN PRIVATE KEY")) return createPrivateKey(encoded.replace(/\\n/g, "\n"));
  const raw = Buffer.from(encoded, "base64");
  if (raw.length === 32) return createPrivateKey({ key: Buffer.concat([x25519Pkcs8Prefix, raw]), format: "der", type: "pkcs8" });
  return createPrivateKey({ key: raw, format: "der", type: "pkcs8" });
}

export function createSiteVerificationHtml() {
  if (!env.ONDC_VERIFICATION_REQUEST_ID || !ondcConfig.signingPrivateKey) {
    const error = new Error("ONDC site verification request ID and signing key are not configured.");
    error.status = 503;
    error.code = "ONDC_SITE_VERIFICATION_NOT_CONFIGURED";
    throw error;
  }
  const key = loadEd25519PrivateKey(ondcConfig.signingPrivateKey);
  const signature = cryptoSign(null, Buffer.from(env.ONDC_VERIFICATION_REQUEST_ID, "utf8"), key).toString("base64");
  return `<!doctype html><html><head><meta name="ondc-site-verification" content="${signature}" /></head><body>ONDC Site Verification Page</body></html>`;
}

export function decryptOnSubscribeChallenge(body) {
  if (!env.ONDC_ENCRYPTION_PRIVATE_KEY || !ondcConfig.subscriberId) {
    const error = new Error("ONDC subscription encryption key or subscriber ID is not configured.");
    error.status = 503;
    error.code = "ONDC_SUBSCRIBE_NOT_CONFIGURED";
    throw error;
  }
  if (body?.subscriber_id !== ondcConfig.subscriberId || typeof body?.challenge !== "string" || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(body.challenge)) {
    const error = new Error("ONDC subscription challenge payload is invalid for this participant.");
    error.status = 400;
    error.code = "ONDC_SUBSCRIBE_PAYLOAD_INVALID";
    throw error;
  }

  const privateKey = loadX25519PrivateKey(env.ONDC_ENCRYPTION_PRIVATE_KEY);
  const registryPublicKey = createPublicKey({
    key: Buffer.from(registryEncryptionKeys[ondcConfig.environment], "base64"),
    format: "der",
    type: "spki",
  });
  const sharedKey = diffieHellman({ privateKey, publicKey: registryPublicKey });
  if (sharedKey.length !== 32) throw new Error("ONDC subscription shared key has an invalid length.");
  const decipher = createDecipheriv("aes-256-ecb", sharedKey, null);
  return Buffer.concat([decipher.update(body.challenge, "base64"), decipher.final()]).toString("utf8");
}
