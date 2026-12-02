import { MongoClient } from "mongodb";
import { env } from "../config/env.js";

let client;
let database;
let connectionState = "disconnected";

export async function connectMongo() {
  if (!env.MONGODB_URI) {
    console.warn("MongoDB is not configured. Set MONGODB_URI in backend/.env.");
    return false;
  }

  client = new MongoClient(env.MONGODB_URI, {
    serverSelectionTimeoutMS: 3000,
    maxPoolSize: 20,
  });

  try {
    await client.connect();
    database = client.db(env.MONGODB_DB_NAME);
    await database.command({ ping: 1 });
    await database.collection("user").createIndex({ email: 1 }, { unique: true, name: "user_email_unique" });
    await database.collection("user").createIndex({ role: 1, isActive: 1 }, { name: "user_role_active" });
    await database.collection("ondcTransactions").createIndex({ transactionId: 1 }, { unique: true, name: "ondc_transaction_id_unique" });
    await database.collection("ondcRequests").createIndex({ transactionId: 1, messageId: 1 }, { unique: true, name: "ondc_request_ids_unique" });
    await database.collection("ondcCallbacks").createIndex({ transactionId: 1, messageId: 1, action: 1 }, { unique: true, name: "ondc_callback_ids_unique" });
    connectionState = "connected";
    console.log("MongoDB connection established.");
    return true;
  } catch (error) {
    connectionState = "disconnected";
    console.error("MongoDB connection failed. Check the service and MONGODB_URI.", error.message);
    await client.close().catch(() => {});
    client = undefined;
    database = undefined;
    return false;
  }
}

export function getDatabase() {
  if (!database || connectionState !== "connected") {
    throw new Error("MongoDB is not connected.");
  }
  return database;
}

export async function getDatabaseHealth() {
  if (!database || connectionState !== "connected") {
    return "disconnected";
  }

  try {
    await database.command({ ping: 1 });
    return "connected";
  } catch {
    connectionState = "disconnected";
    return connectionState;
  }
}

export async function closeMongo() {
  connectionState = "disconnected";
  database = undefined;
  if (client) {
    await client.close();
    client = undefined;
  }
}
