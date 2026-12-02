import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { Router } from "express";
import rateLimit from "express-rate-limit";
import { ObjectId } from "mongodb";
import { z } from "zod";
import { env } from "../config/env.js";
import { getDatabase, getDatabaseHealth } from "../database/mongodb.js";
import { requireAuth } from "../auth/middleware.js";
import { createAccessToken } from "../auth/token.js";

export const authRouter = Router();
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: { code: "LOGIN_RATE_LIMITED", message: "Too many sign-in attempts. Try again later." } },
});
const roles = ["superadmin", "admin", "rider"];
const loginSchema = z.object({
  email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
  password: z.string().min(1).max(128),
  role: z.enum(roles),
});
const dummyHash = await bcrypt.hash(randomBytes(24).toString("hex"), 12);
const cookieOptions = {
  httpOnly: true,
  secure: env.NODE_ENV === "production",
  sameSite: "strict",
  path: "/api",
  maxAge: 15 * 60 * 1000,
};

authRouter.post("/login", loginLimiter, async (request, response) => {
  const parsed = loginSchema.safeParse(request.body);
  if (!parsed.success) {
    return response.status(400).json({ error: { code: "INVALID_LOGIN", message: "Enter a valid email, password and account type." } });
  }

  if (await getDatabaseHealth() !== "connected") {
    return response.status(503).json({ error: { code: "DATABASE_UNAVAILABLE", message: "Sign-in is temporarily unavailable because the account database cannot be reached." } });
  }

  const { email, password, role } = parsed.data;
  const users = getDatabase().collection("user");
  const user = await users.findOne({ email, isActive: true });
  const passwordMatches = await bcrypt.compare(password, user?.passwordHash || dummyHash);

  if (!user || !passwordMatches || user.role !== role) {
    return response.status(401).json({ error: { code: "INVALID_CREDENTIALS", message: "Email, password or account type is incorrect." } });
  }

  const token = await createAccessToken(user);
  response.cookie("trimurya_access", token, cookieOptions);
  return response.status(200).json({
    user: { id: user._id.toString(), name: user.name, email: user.email, role: user.role },
  });
});

authRouter.get("/me", requireAuth, async (request, response) => {
  if (await getDatabaseHealth() !== "connected") {
    return response.status(503).json({ error: { code: "DATABASE_UNAVAILABLE", message: "The account database cannot be reached." } });
  }

  const user = await getDatabase().collection("user").findOne(
    { _id: new ObjectId(request.auth.sub), isActive: true },
    { projection: { name: 1, email: 1, role: 1 } },
  );

  if (!user) {
    response.clearCookie("trimurya_access", cookieOptions);
    return response.status(401).json({ error: { code: "ACCOUNT_INACTIVE", message: "This account is unavailable. Contact your administrator." } });
  }

  return response.status(200).json({ user: { id: user._id.toString(), name: user.name, email: user.email, role: user.role } });
});

authRouter.post("/logout", (_request, response) => {
  response.clearCookie("trimurya_access", cookieOptions);
  return response.status(200).json({ message: "Signed out." });
});
