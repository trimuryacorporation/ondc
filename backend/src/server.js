import { app } from "./app.js";
import { env } from "./config/env.js";
import { configureMongoDns } from "./config/mongo-dns.js";
import { closeMongo, connectMongo } from "./database/mongodb.js";

configureMongoDns();

const server = app.listen(env.PORT, () => {
  console.log(`Trimurya Buyer API listening on http://localhost:${env.PORT} (${env.NODE_ENV})`);
});

let shuttingDown = false;
let mongoRetryTimer;

async function connectMongoInBackground() {
  const connected = await connectMongo();
  if (!connected && env.MONGODB_URI && !shuttingDown) {
    mongoRetryTimer = setTimeout(connectMongoInBackground, 30000);
    mongoRetryTimer.unref();
  }
}

void connectMongoInBackground();

async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  if (mongoRetryTimer) clearTimeout(mongoRetryTimer);
  console.log(`${signal} received; closing API and MongoDB connection.`);

  server.close(async (error) => {
    await closeMongo();
    if (error) {
      console.error("HTTP server shutdown failed.", error.message);
      process.exitCode = 1;
    }
  });
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
