import cors from "cors";
import cookieParser from "cookie-parser";
import express from "express";
import rateLimit from "express-rate-limit";
import helmet from "helmet";
import { z } from "zod";
import { env } from "./config/env.js";
import { getDatabaseHealth } from "./database/mongodb.js";
import { authRouter } from "./routes/auth.js";
import { staffRouter } from "./routes/staff.js";
import { ondcApiRouter, ondcCallbackRouter } from "./integrations/ondc/routes.js";
import { createSiteVerificationHtml } from "./integrations/ondc/onboarding.js";

export const app = express();

app.disable("x-powered-by");
app.use(helmet());
app.use(cors({ origin: env.CORS_ORIGIN, credentials: true }));
app.use(cookieParser());
// ONDC catalogue callbacks may carry sizeable seller catalogues. Keep a bounded
// body limit large enough for valid RET11 callback payloads.
app.use(express.json({ limit: "5mb" }));
app.use(rateLimit({ windowMs: 60_000, limit: 120, standardHeaders: "draft-8", legacyHeaders: false }));

app.get("/api/health/live", (_request, response) => {
  response.status(200).json({ status: "ok", service: "trimurya-buyer-api" });
});

app.get("/api/health", async (_request, response) => {
  const database = await getDatabaseHealth();
  const healthy = database === "connected";

  response.status(healthy ? 200 : 503).json({
    status: healthy ? "ok" : "degraded",
    service: "trimurya-buyer-api",
    database,
    environment: env.NODE_ENV,
    timestamp: new Date().toISOString(),
  });
});

app.use("/api/auth", authRouter);
app.use("/api/staff", staffRouter);
app.use("/api/ondc", ondcApiRouter);
app.use("/ondc", ondcCallbackRouter);
app.get("/ondc-site-verification.html", (_request, response, next) => {
  try {
    response.type("html").set("Cache-Control", "no-store").send(createSiteVerificationHtml());
  } catch (error) { next(error); }
});

app.get("/api/catalogue/search", (request, response) => {
  const query = z.object({
    q: z.string().trim().max(120).optional(),
    category: z.string().trim().max(80).optional(),
    city: z.string().trim().min(1).max(80),
  }).safeParse(request.query);

  if (!query.success) {
    return response.status(400).json({
      error: { code: "INVALID_SEARCH", message: "Enter a valid search term and delivery city." },
    });
  }

  return response.status(503).json({
    error: {
      code: "ONDC_CATALOGUE_NOT_CONNECTED",
      message: "Live restaurant and menu search will be available after the ONDC catalogue is connected.",
    },
    search: { ...query.data, results: null },
  });
});

app.post("/api/auth/otp/request", async (request, response) => {
  const input = z.object({
    phoneNumber: z.string().trim().regex(/^(?:\+91)?[6-9]\d{9}$/, "Enter a valid Indian mobile number."),
  }).safeParse(request.body);

  if (!input.success) {
    return response.status(400).json({
      error: { code: "INVALID_PHONE_NUMBER", message: "Enter a valid 10-digit Indian mobile number." },
    });
  }

  const database = await getDatabaseHealth();
  if (database !== "connected") {
    return response.status(503).json({
      error: { code: "AUTH_DATABASE_UNAVAILABLE", message: "Phone sign-in is temporarily unavailable because the account database cannot be reached." },
    });
  }

  return response.status(503).json({
    error: { code: "OTP_PROVIDER_NOT_CONFIGURED", message: "Phone sign-in is waiting for the selected SMS provider configuration." },
  });
});

app.use((_request, response) => {
  response.status(404).json({ error: { code: "NOT_FOUND", message: "The requested API route was not found." } });
});

app.use((error, _request, response, _next) => {
  console.error("API request failed", { code: error.code || "INTERNAL_ERROR", message: error.message });
  response.status(error.status || 500).json({
    error: {
      code: error.code || "INTERNAL_ERROR",
      message: error.status ? error.message : "An unexpected server error occurred.",
    },
  });
});
