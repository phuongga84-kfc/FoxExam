import "dotenv/config";
import { z } from "zod";
export const env = z
  .object({
    JWT_SECRET: z.string().min(32),
    MONGODB_URI: z
      .string()
      .trim()
      .regex(
        /^mongodb(?:\+srv)?:\/\//,
        "Cần đặt MONGODB_URI trong backend/.env",
      ),
    MONGODB_USERNAME: z.string().optional(),
    MONGODB_PASSWORD: z.string().optional(),
    MONGODB_DATABASE: z.string().trim().min(1).default("foxexam"),
    WEB_ORIGIN: z.string().url(),
    TRUSTED_PROXY: z.string().trim().min(1).optional(),
    PORT: z.coerce.number().int().default(4000),
    NODE_ENV: z.string().default("development"),
    SMTP_URL: z.string().optional(),
    MAIL_FROM: z.string().optional(),
  })
  .parse(process.env);
if (env.NODE_ENV === "production" && !env.WEB_ORIGIN.startsWith("https://"))
  throw Error("WEB_ORIGIN cần HTTPS");
