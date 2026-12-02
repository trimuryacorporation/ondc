import { env } from "../../config/env.js";
import { z } from "zod";

const gateways = {
  preprod: "https://preprod.gateway.ondc.org",
  prod: "https://prod.gateway.ondc.org",
};

const registries = {
  preprod: "https://preprod.registry.ondc.org/v2.0/lookup",
  prod: "https://prod.registry.ondc.org/v2.0/lookup",
};

let cityCodes = {};
try {
  cityCodes = z.record(z.string().trim().min(1), z.string().regex(/^std:\d{3,5}$/))
    .parse(JSON.parse(env.ONDC_CITY_CODES_JSON));
} catch {
  throw new Error("ONDC_CITY_CODES_JSON must map display city names to verified std: city codes.");
}

export const ondcConfig = Object.freeze({
  environment: env.ONDC_ENV,
  domain: "ONDC:RET11",
  contractVersion: "1.2.5",
  coreVersion: env.ONDC_CORE_VERSION,
  subscriberId: env.ONDC_SUBSCRIBER_ID,
  subscriberUrl: env.ONDC_SUBSCRIBER_URL?.replace(/\/$/, ""),
  uniqueKeyId: env.ONDC_UNIQUE_KEY_ID,
  signingPrivateKey: env.ONDC_SIGNING_PRIVATE_KEY,
  cityCodes,
  gatewayUrl: gateways[env.ONDC_ENV],
  registryUrl: registries[env.ONDC_ENV],
  callbackPath: "/ondc",
  get isReady() {
    return Boolean(this.subscriberId && this.subscriberUrl && this.uniqueKeyId && this.signingPrivateKey);
  },
});

export function ondcPublicStatus() {
  const citiesConfigured = Object.keys(ondcConfig.cityCodes).length > 0;
  const missing = [
    ["ONDC_SUBSCRIBER_ID", ondcConfig.subscriberId],
    ["ONDC_SUBSCRIBER_URL", ondcConfig.subscriberUrl],
    ["ONDC_UNIQUE_KEY_ID", ondcConfig.uniqueKeyId],
    ["ONDC_SIGNING_PRIVATE_KEY", ondcConfig.signingPrivateKey],
  ].filter(([, value]) => !value).map(([name]) => name);
  if (!citiesConfigured) missing.push("ONDC_CITY_CODES_JSON");
  const verificationMissing = [
    ["ONDC_ENCRYPTION_PRIVATE_KEY", env.ONDC_ENCRYPTION_PRIVATE_KEY],
    ["ONDC_VERIFICATION_REQUEST_ID", env.ONDC_VERIFICATION_REQUEST_ID],
  ].filter(([, value]) => !value).map(([name]) => name);
  return {
    configured: ondcConfig.isReady && citiesConfigured,
    participantConfigured: ondcConfig.isReady,
    subscriptionVerificationReady: ondcConfig.isReady && verificationMissing.length === 0,
    environment: ondcConfig.environment,
    domain: ondcConfig.domain,
    contractVersion: ondcConfig.contractVersion,
    coreVersion: ondcConfig.coreVersion,
    callbackUrl: ondcConfig.subscriberUrl ? `${ondcConfig.subscriberUrl}${ondcConfig.callbackPath}` : null,
    configuredCities: Object.keys(ondcConfig.cityCodes),
    missing,
    verificationMissing,
  };
}
