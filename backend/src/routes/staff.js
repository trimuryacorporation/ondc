import bcrypt from "bcryptjs";
import { Router } from "express";
import { z } from "zod";
import { ObjectId } from "mongodb";
import { getDatabase, getDatabaseHealth } from "../database/mongodb.js";
import { requireAuth, requireRoles } from "../auth/middleware.js";
import { ondcPublicStatus } from "../integrations/ondc/config.js";

export const staffRouter = Router();
const createStaffSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
  password: z.string().min(8).max(128),
  role: z.enum(["admin", "rider"]),
});
const updateStaffSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  role: z.enum(["admin", "rider"]).optional(),
  isActive: z.boolean().optional(),
  password: z.string().min(8).max(128).optional(),
}).refine((value) => Object.keys(value).length > 0);

staffRouter.get("/users", requireAuth, requireRoles("superadmin"), async (_request, response) => {
  if (await getDatabaseHealth() !== "connected") {
    return response.status(503).json({ error: { code: "DATABASE_UNAVAILABLE", message: "The account database cannot be reached." } });
  }

  const users = await getDatabase().collection("user")
    .find({}, { projection: { name: 1, email: 1, role: 1, isActive: 1, createdAt: 1 } })
    .sort({ createdAt: -1 })
    .limit(200)
    .toArray();

  return response.status(200).json({ users: users.map((user) => ({ ...user, id: user._id.toString(), _id: undefined })) });
});

staffRouter.post("/users", requireAuth, requireRoles("superadmin"), async (request, response) => {
  const parsed = createStaffSchema.safeParse(request.body);
  if (!parsed.success) {
    return response.status(400).json({ error: { code: "INVALID_STAFF_ACCOUNT", message: "Enter a name, valid email, password with at least 8 characters and an Admin or Rider role." } });
  }

  if (await getDatabaseHealth() !== "connected") {
    return response.status(503).json({ error: { code: "DATABASE_UNAVAILABLE", message: "The account database cannot be reached." } });
  }

  const { name, email, password, role } = parsed.data;
  const now = new Date();
  const user = {
    name,
    email,
    role,
    passwordHash: await bcrypt.hash(password, 12),
    isActive: true,
    createdAt: now,
    updatedAt: now,
    createdBy: request.auth.sub,
  };

  try {
    const result = await getDatabase().collection("user").insertOne(user);
    return response.status(201).json({ user: { id: result.insertedId.toString(), name, email, role, isActive: true, createdAt: now } });
  } catch (error) {
    if (error.code === 11000) {
      return response.status(409).json({ error: { code: "EMAIL_ALREADY_EXISTS", message: "An account with that email already exists." } });
    }
    throw error;
  }
});

staffRouter.patch("/users/:id", requireAuth, requireRoles("superadmin"), async (request, response) => {
  const id = ObjectId.isValid(request.params.id) ? new ObjectId(request.params.id) : null;
  const parsed = updateStaffSchema.safeParse(request.body);
  if (!id || !parsed.success) {
    return response.status(400).json({ error: { code: "INVALID_STAFF_UPDATE", message: "Choose a valid staff account and at least one valid field to update." } });
  }
  if (await getDatabaseHealth() !== "connected") {
    return response.status(503).json({ error: { code: "DATABASE_UNAVAILABLE", message: "The account database cannot be reached." } });
  }
  const users = getDatabase().collection("user");
  const target = await users.findOne({ _id: id });
  if (!target) return response.status(404).json({ error: { code: "STAFF_NOT_FOUND", message: "Staff account was not found." } });
  if (target.role === "superadmin") {
    return response.status(403).json({ error: { code: "PROTECTED_SUPERADMIN", message: "The seeded Super Admin account cannot be changed through staff management." } });
  }

  const { password, ...fields } = parsed.data;
  if (password) fields.passwordHash = await bcrypt.hash(password, 12);
  await users.updateOne({ _id: id }, { $set: { ...fields, updatedAt: new Date() } });
  const updated = await users.findOne({ _id: id }, { projection: { name: 1, email: 1, role: 1, isActive: 1, createdAt: 1 } });
  return response.json({ user: { id: updated._id.toString(), name: updated.name, email: updated.email, role: updated.role, isActive: updated.isActive, createdAt: updated.createdAt } });
});

staffRouter.get("/ondc-summary", requireAuth, requireRoles("superadmin", "admin"), async (_request, response) => {
  if (await getDatabaseHealth() !== "connected") {
    return response.status(503).json({ error: { code: "DATABASE_UNAVAILABLE", message: "The transaction database cannot be reached." } });
  }
  const db = getDatabase();
  const [transactions, callbacks, recentTransactions] = await Promise.all([
    db.collection("ondcTransactions").countDocuments({}),
    db.collection("ondcCallbacks").countDocuments({}),
    db.collection("ondcTransactions").find({}, { projection: { transactionId: 1, action: 1, state: 1, city: 1, createdAt: 1, updatedAt: 1 } }).sort({ createdAt: -1 }).limit(20).toArray(),
  ]);
  return response.json({
    ondc: ondcPublicStatus(),
    transactions,
    callbacks,
    recentTransactions: recentTransactions.map((entry) => ({ ...entry, id: entry._id.toString(), _id: undefined })),
  });
});
