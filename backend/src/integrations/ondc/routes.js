import { Router } from "express";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { getDatabaseHealth } from "../../database/mongodb.js";
import { ondcPublicStatus } from "./config.js";
import { persistCallback, searchOnNetwork, validateSearchInput, getSearchTransaction } from "./service.js";
import { verifyCallbackHeaders } from "./signing.js";
import { decryptOnSubscribeChallenge } from "./onboarding.js";

export const ondcApiRouter = Router();
export const ondcCallbackRouter = Router();

const searchLimiter = rateLimit({ windowMs: 60_000, limit: 20, standardHeaders: "draft-8", legacyHeaders: false });
// Only acknowledge callbacks for operations this build can process safely.
const actions = new Set(["on_search"]);

ondcCallbackRouter.post("/on_subscribe", async (request, response, next) => {
  try {
    const answer = decryptOnSubscribeChallenge(request.body);
    return response.status(200).json({ answer });
  } catch (error) { return next(error); }
});

// Subscriber URL is a callback base, not a human-facing page. A simple GET
// status response makes the configured URL understandable when opened in a browser.
ondcCallbackRouter.get("/", (_request, response) => response.status(200).json({
  service: "Trimurya ONDC RET11 callback endpoint",
  method: "POST",
  supportedActions: [...actions],
  note: "ONDC callbacks must be signed and are delivered to /ondc/:action.",
}));
ondcCallbackRouter.get("/:action", (request, response) => {
  response.set("Allow", "POST");
  return response.status(405).json({
    error: {
      code: "CALLBACK_POST_REQUIRED",
      message: `ONDC callbacks use POST /ondc/${request.params.action}; opening this URL in a browser is not a callback test.`,
    },
  });
});

ondcApiRouter.get("/status", (_request, response) => response.json(ondcPublicStatus()));

ondcApiRouter.post("/search", searchLimiter, async (request, response, next) => {
  if (await getDatabaseHealth() !== "connected") {
    return response.status(503).json({ error: { code: "DATABASE_UNAVAILABLE", message: "The transaction database cannot be reached." } });
  }
  const parsed = validateSearchInput(request.body);
  if (!parsed.success) {
    return response.status(400).json({ error: { code: "INVALID_ONDC_SEARCH", message: "Choose a configured city and provide a valid delivery GPS coordinate." } });
  }
  try {
    return response.status(202).json(await searchOnNetwork(parsed.data));
  } catch (error) { return next(error); }
});

ondcApiRouter.get("/search/:transactionId", async (request, response) => {
  const id = z.string().uuid().safeParse(request.params.transactionId);
  if (!id.success) return response.status(400).json({ error: { code: "INVALID_TRANSACTION_ID", message: "Invalid ONDC transaction ID." } });
  if (await getDatabaseHealth() !== "connected") {
    return response.status(503).json({ error: { code: "DATABASE_UNAVAILABLE", message: "The transaction database cannot be reached." } });
  }
  const transaction = await getSearchTransaction(id.data);
  if (!transaction) return response.status(404).json({ error: { code: "ONDC_TRANSACTION_NOT_FOUND", message: "Search transaction was not found." } });
  return response.json(transaction);
});

ondcCallbackRouter.post("/:action", async (request, response, next) => {
  const { action } = request.params;
  if (!actions.has(action)) return response.status(404).json({ error: { code: "ONDC_CALLBACK_ACTION_UNSUPPORTED", message: "Unsupported ONDC callback action." } });
  if (await getDatabaseHealth() !== "connected") {
    return response.status(503).json({ error: { code: "DATABASE_UNAVAILABLE", message: "Callback storage is unavailable; the callback was not acknowledged." } });
  }
  try {
    if (!(await verifyCallbackHeaders(request.headers, request.body))) {
      return response.status(401).json({ error: { code: "ONDC_SIGNATURE_INVALID", message: "Callback signature verification failed." } });
    }
    await persistCallback(action, request.body);
    // Beckn callback ACK shape; idempotency details stay internal.
    return response.status(200).json({ message: { ack: { status: "ACK" } } });
  } catch (error) { return next(error); }
});
