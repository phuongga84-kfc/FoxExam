import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
import { randomBytes } from "node:crypto";
const db = await MongoMemoryServer.create();
Object.assign(process.env, {
  JWT_SECRET: randomBytes(48).toString("hex"),
  MONGODB_URI: db.getUri(),
  WEB_ORIGIN: "http://127.0.0.1:5191",
  NODE_ENV: "test",
  SMTP_URL: "",
  MAIL_FROM: "",
});
const { app } = await import("../src/app.js");
await mongoose.connect(db.getUri());
await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
const server = app.listen(4191, "127.0.0.1");
async function close() {
  server.close();
  await mongoose.disconnect();
  await db.stop();
  process.exit();
}
process.on("SIGTERM", close);
process.on("SIGINT", close);
