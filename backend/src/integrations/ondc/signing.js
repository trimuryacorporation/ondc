import { createAuthorizationHeader, isHeaderValid } from "ondc-crypto-sdk-nodejs";
import { ondcConfig } from "./config.js";

const publicKeyCache = new Map();
const cacheDurationMs = 60 * 60 * 1000;

export function requireOnboarding() {
  if (!ondcConfig.isReady) {
    const error = new Error("ONDC buyer participant onboarding settings are incomplete.");
    error.status = 503;
    error.code = "ONDC_NOT_CONFIGURED";
    throw error;
  }
}

export async function signOnNetwork(body) {
  requireOnboarding();
  return createAuthorizationHeader({
    body,
    privateKey: ondcConfig.signingPrivateKey,
    subscriberId: ondcConfig.subscriberId,
    subscriberUniqueKeyId: ondcConfig.uniqueKeyId,
  });
}

function parseKeyId(header) {
  const match = header?.match(/keyId="([^"]+)"/i);
  if (!match) return null;
  const headerAlgorithm = header.match(/algorithm="([^"]+)"/i)?.[1];
  const [subscriberId, uniqueKeyId, keyAlgorithm] = match[1].split("|");
  if (!subscriberId || !uniqueKeyId || keyAlgorithm?.toLowerCase() !== "ed25519" || headerAlgorithm?.toLowerCase() !== keyAlgorithm.toLowerCase()) return null;
  const created = Number(header.match(/created="(\d+)"/i)?.[1]);
  const expires = Number(header.match(/expires="(\d+)"/i)?.[1]);
  const now = Math.floor(Date.now() / 1000);
  if (!Number.isSafeInteger(created) || !Number.isSafeInteger(expires) || expires < created || created > now + 60 || expires < now) return null;
  return { subscriberId, uniqueKeyId };
}

function findParticipantKey(value, subscriberId, uniqueKeyId) {
  if (Array.isArray(value)) {
    for (const child of value) {
      const found = findParticipantKey(child, subscriberId, uniqueKeyId);
      if (found) return found;
    }
    return null;
  }
  if (!value || typeof value !== "object") return null;

  const recordSubscriber = value.subscriber_id ?? value.subscriberId;
  const recordKeyId = value.unique_key_id ?? value.uniqueKeyId;
  const publicKey = value.signing_public_key ?? value.signingPublicKey;
  if (recordSubscriber === subscriberId && recordKeyId === uniqueKeyId && typeof publicKey === "string") return publicKey;

  for (const child of Object.values(value)) {
    const found = findParticipantKey(child, subscriberId, uniqueKeyId);
    if (found) return found;
  }
  return null;
}

async function lookupParticipantKey(subscriberId, uniqueKeyId) {
  const cacheKey = `${subscriberId}|${uniqueKeyId}`;
  const cached = publicKeyCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) return cached.publicKey;

  requireOnboarding();
  const body = { country: "IND", domain: ondcConfig.domain };
  const authorization = await signOnNetwork(body);
  const response = await fetch(ondcConfig.registryUrl, {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/json", Authorization: authorization },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error(`ONDC Registry lookup failed with HTTP ${response.status}.`);
  const records = await response.json();
  const publicKey = findParticipantKey(records, subscriberId, uniqueKeyId);
  if (!publicKey) throw new Error("The sender key was not found in the ONDC Registry response.");
  publicKeyCache.set(cacheKey, { publicKey, expiresAt: Date.now() + cacheDurationMs });
  return publicKey;
}

export async function verifyCallbackHeaders(headers, body) {
  const authorization = headers.authorization;
  const gatewayAuthorization = headers["x-gateway-authorization"];
  // ONDC instructs receivers to verify the originator and gateway-forwarded
  // signatures when a callback is routed through the network gateway.
  if (!authorization || !gatewayAuthorization) return false;

  const signatures = [authorization, gatewayAuthorization];
  for (const header of signatures) {
    const key = parseKeyId(header);
    if (!key) return false;
    const publicKey = await lookupParticipantKey(key.subscriberId, key.uniqueKeyId);
    if (!(await isHeaderValid({ header, body, publicKey }))) return false;
  }
  return true;
}
