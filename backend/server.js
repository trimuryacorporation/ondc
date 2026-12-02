import process from "node:process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const projectDirectory = dirname(fileURLToPath(import.meta.url));

try {
  process.loadEnvFile(resolve(projectDirectory, ".env"));
} catch (error) {
  if (error.code !== "ENOENT") throw error;
}

await import("./src/server.js");
