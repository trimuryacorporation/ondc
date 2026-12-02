import { randomUUID } from "node:crypto";
import { z } from "zod";
import { getDatabase } from "../../database/mongodb.js";
import { ondcConfig } from "./config.js";
import { requireOnboarding, signOnNetwork } from "./signing.js";

const gpsSchema = z.string().regex(/^[-+]?([1-8]?\d(?:\.\d+)?|90(?:\.0+)?),\s*[-+]?(180(?:\.0+)?|(?:1[0-7]\d|[1-9]?\d)(?:\.\d+)?)$/);
const searchSchema = z.object({
  city: z.string().trim().min(1).max(80),
  query: z.string().trim().max(120).optional().default(""),
  gps: gpsSchema,
});

export function validateSearchInput(value) {
  return searchSchema.safeParse(value);
}

export async function searchOnNetwork(input) {
  requireOnboarding();
  const cityCode = ondcConfig.cityCodes[input.city];
  if (typeof cityCode !== "string" || !cityCode.startsWith("std:")) {
    const error = new Error("This city has no configured ONDC std city code.");
    error.status = 400;
    error.code = "ONDC_CITY_NOT_CONFIGURED";
    throw error;
  }

  const transactionId = randomUUID();
  const messageId = randomUUID();
  const context = {
    domain: ondcConfig.domain,
    country: "IND",
    city: cityCode,
    action: "search",
    core_version: ondcConfig.coreVersion,
    bap_id: ondcConfig.subscriberId,
    bap_uri: ondcConfig.subscriberUrl,
    transaction_id: transactionId,
    message_id: messageId,
    timestamp: new Date().toISOString(),
    ttl: "PT30S",
  };
  const intent = {
    fulfillment: { type: "Delivery", end: { location: { gps: input.gps } } },
  };
  if (input.query) intent.item = { descriptor: { name: input.query } };
  const payload = { context, message: { intent } };
  const authorization = await signOnNetwork(payload);
  const transactions = getDatabase().collection("ondcTransactions");
  const requests = getDatabase().collection("ondcRequests");
  await transactions.insertOne({
    transactionId,
    messageId,
    action: "search",
    domain: ondcConfig.domain,
    contractVersion: ondcConfig.contractVersion,
    state: "search_sent",
    city: input.city,
    cityCode,
    query: input.query,
    createdAt: new Date(),
    updatedAt: new Date(),
    catalogs: [],
  });
  await requests.insertOne({ transactionId, messageId, action: "search", payload, createdAt: new Date() });

  try {
    const response = await fetch(`${ondcConfig.gatewayUrl}/search`, {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/json", Authorization: authorization },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(10000),
    });
    const acknowledgement = await response.json().catch(() => null);
    await requests.updateOne({ transactionId, messageId }, {
      $set: { httpStatus: response.status, acknowledgement, respondedAt: new Date() },
    });
    if (!response.ok || acknowledgement?.message?.ack?.status !== "ACK") {
      await transactions.updateOne({ transactionId }, { $set: { state: "search_rejected", updatedAt: new Date() } });
      const error = new Error("ONDC Gateway did not acknowledge the search request.");
      error.status = 502;
      error.code = "ONDC_SEARCH_REJECTED";
      throw error;
    }
  } catch (error) {
    if (!error.status) {
      await transactions.updateOne({ transactionId }, { $set: { state: "search_error", updatedAt: new Date() } });
      error.status = 502;
      error.code = "ONDC_GATEWAY_UNAVAILABLE";
      error.message = "Could not reach the configured ONDC Gateway.";
    }
    throw error;
  }

  return { transactionId, messageId, state: "search_sent", acknowledgement: { status: "ACK" } };
}

export async function getSearchTransaction(transactionId) {
  return getDatabase().collection("ondcTransactions").findOne(
    { transactionId, action: "search", domain: ondcConfig.domain },
    { projection: { _id: 0, transactionId: 1, state: 1, city: 1, query: 1, catalogs: 1, createdAt: 1, updatedAt: 1 } },
  );
}

export async function persistCallback(action, payload) {
  const context = payload?.context;
  if (!context || context.domain !== ondcConfig.domain || context.action !== action) {
    const error = new Error("Callback context does not match the RET11 action.");
    error.status = 400;
    error.code = "ONDC_CALLBACK_CONTEXT_INVALID";
    throw error;
  }
  if (!context.transaction_id || !context.message_id) {
    const error = new Error("Callback is missing its transaction or message ID.");
    error.status = 400;
    error.code = "ONDC_CALLBACK_ID_MISSING";
    throw error;
  }

  const transaction = await getDatabase().collection("ondcTransactions").findOne({
    transactionId: context.transaction_id,
    domain: ondcConfig.domain,
    action: "search",
  }, { projection: { _id: 1 } });
  if (!transaction) {
    const error = new Error("Callback transaction does not match a recorded ONDC search.");
    error.status = 404;
    error.code = "ONDC_CALLBACK_TRANSACTION_NOT_FOUND";
    throw error;
  }

  const callbacks = getDatabase().collection("ondcCallbacks");
  try {
    await callbacks.insertOne({
      transactionId: context.transaction_id,
      messageId: context.message_id,
      action,
      payload,
      createdAt: new Date(),
    });
  } catch (error) {
    if (error.code === 11000) return { duplicate: true };
    throw error;
  }

  const update = { $set: { state: action, updatedAt: new Date(), lastCallbackAction: action } };
  if (action === "on_search") {
    const catalog = payload.message?.catalog;
    if (catalog) update.$push = { catalogs: { messageId: context.message_id, catalog, receivedAt: new Date() } };
  } else if (payload.message?.order) {
    update.$set.lastOrder = payload.message.order;
  } else if (payload.message?.tracking) {
    update.$set.lastTracking = payload.message.tracking;
  }

  await getDatabase().collection("ondcTransactions").updateOne(
    { transactionId: context.transaction_id, domain: ondcConfig.domain },
    update,
  );
  return { duplicate: false };
}

export async function ensureOndcIndexes() {
  const db = getDatabase();
  await db.collection("ondcTransactions").createIndex({ transactionId: 1 }, { unique: true, name: "ondc_transaction_id_unique" });
  await db.collection("ondcRequests").createIndex({ transactionId: 1, messageId: 1 }, { unique: true, name: "ondc_request_ids_unique" });
  await db.collection("ondcCallbacks").createIndex({ transactionId: 1, messageId: 1, action: 1 }, { unique: true, name: "ondc_callback_ids_unique" });
}
