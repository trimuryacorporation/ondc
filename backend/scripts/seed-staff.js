import bcrypt from "bcryptjs";
import { configureMongoDns } from "../src/config/mongo-dns.js";
import { env } from "../src/config/env.js";
import { closeMongo, connectMongo, getDatabase } from "../src/database/mongodb.js";

configureMongoDns();

const password = process.env.STAFF_DEFAULT_PASSWORD;
if (!password || password.length < 8 || password.length > 128) {
  console.error("Set STAFF_DEFAULT_PASSWORD (8 to 128 characters) in backend/.env before seeding staff accounts.");
  process.exit(1);
}

const accounts = [
  { name: "Trimurya Super Admin", email: "superadmin@trimurya.com", role: "superadmin" },
  { name: "Trimurya Admin", email: "admin@trimurya.com", role: "admin" },
  { name: "Trimurya Rider", email: "rider@trimurya.com", role: "rider" },
];

try {
  if (!(await connectMongo())) throw new Error("MongoDB is unavailable; staff accounts were not seeded.");
  const users = getDatabase().collection("user");
  const passwordHash = await bcrypt.hash(password, 12);
  const now = new Date();

  for (const account of accounts) {
    await users.updateOne(
      { email: account.email },
      {
        $set: { ...account, passwordHash, isActive: true, updatedAt: now },
        $setOnInsert: { createdAt: now },
      },
      { upsert: true },
    );
    const saved = await users.findOne({ email: account.email }, { projection: { _id: 1 } });
    console.log(`${account.role}: ${account.email} (ID: ${saved._id.toString()})`);
  }

  console.log("Staff seed completed. Passwords are stored as bcrypt hashes.");
} catch (error) {
  console.error("Staff seed failed:", error.message);
  process.exitCode = 1;
} finally {
  await closeMongo();
}
