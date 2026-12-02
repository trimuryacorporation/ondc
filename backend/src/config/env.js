import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  CORS_ORIGIN: z.string().url().default("http://localhost:3000"),
  MONGODB_URI: z.string().trim().min(1).optional(),
  MONGODB_DB_NAME: z.string().trim().min(1).default("trimurya_food"),
  JWT_SECRET: z.string().min(32, "JWT_SECRET must be at least 32 characters long."),
  SUPERADMIN_NAME: z.string().trim().min(2).max(80).optional(),
  SUPERADMIN_EMAIL: z.string().trim().email().transform((value) => value.toLowerCase()).optional(),
  SUPERADMIN_PASSWORD: z.string().min(12).max(128).optional(),
  ONDC_ENV: z.enum(["preprod", "prod"]).default("preprod"),
  ONDC_SUBSCRIBER_ID: z.string().trim().min(1).optional(),
  ONDC_SUBSCRIBER_URL: z.string().url().optional(),
  ONDC_UNIQUE_KEY_ID: z.string().trim().min(1).optional(),
  ONDC_SIGNING_PRIVATE_KEY: z.string().trim().min(1).optional(),
  ONDC_ENCRYPTION_PRIVATE_KEY: z.string().trim().min(1).optional(),
  ONDC_VERIFICATION_REQUEST_ID: z.string().trim().min(1).optional(),
  ONDC_CORE_VERSION: z.string().trim().default("1.2.0"),
  ONDC_CITY_CODES_JSON: z.string().default("{}"),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error("Invalid environment configuration:", parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;
