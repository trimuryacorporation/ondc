import bcrypt from "bcryptjs";
import { env } from "../src/config/env.js";
import { closeMongo, connectMongo, getDatabase } from "../src/database/mongodb.js";

const name = env.SUPERADMIN_NAME;
const email = env.SUPERADMIN_EMAIL;
const password = env.SUPERADMIN_PASSWORD;

if (!name || !email || !password) {
  console.error("Set SUPERADMIN_NAME, SUPERADMIN_EMAIL and SUPERADMIN_PASSWORD in backend/.env before running this one-time seed.");
  process.exit(1);
}

try {
  const connected = await connectMongo();
  if (!connected) throw new Error("MongoDB connection failed. Check backend/.env and network access.");

  const users = getDatabase().collection("user");
  const existing = await users.findOne({ role: "superadmin" }, { projection: { _id: 1 } });
  if (existing) {
    console.log("A superadmin account already exists; no account was changed.");
  } else {
    const now = new Date();
    await users.insertOne({
      name,
      email,
      role: "superadmin",
      passwordHash: await bcrypt.hash(password, 12),
      isActive: true,
      createdAt: now,
      updatedAt: now,
    });
    console.log(`Superadmin account created for ${email}.`);
  }
} catch (error) {
  console.error("Could not seed superadmin:", error.message);
  process.exitCode = 1;
} finally {
  await closeMongo();
}
