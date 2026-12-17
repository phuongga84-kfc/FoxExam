import { consent } from "./consent.js";
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import request from "supertest";
import type { Express } from "express";
let db: MongoMemoryServer, app: Express;
before(async () => {
  db = await MongoMemoryServer.create();
  process.env.SMTP_URL = "";
  process.env.MAIL_FROM = "";
  process.env.MONGODB_URI = db.getUri();
  process.env.JWT_SECRET = randomBytes(40).toString("hex");
  process.env.WEB_ORIGIN = "http://localhost:5173";
  app = (await import("../src/app.js")).app;
  await mongoose.connect(db.getUri());
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
});
after(async () => {
  await mongoose.disconnect();
  await db?.stop();
});
test("Hồ sơ giữ nguyên vai trò và phiên hết hạn yêu cầu đăng nhập lại", async () => {
  const { Session, User } = await import("../src/models/index.js");
  const label = "FOXTEST-" + randomBytes(5).toString("hex");
  const email = label.toLowerCase() + "@example.test";
  const password = randomBytes(24).toString("hex");
  const client = request.agent(app);
  await client
    .post("/api/auth/register")
    .send({
      consent,
      fullName: label,
      role: "student",
      email,
      password,
      confirmPassword: password,
    })
    .expect(201);
  const login = await client
    .post("/api/auth/login")
    .send({ email, password })
    .expect(200);
  const token = login.body.accessToken;
  await client
    .patch("/api/users/profile")
    .auth(token, { type: "bearer" })
    .send({ role: "teacher" })
    .expect(400);
  const me = await client
    .get("/api/auth/me")
    .auth(token, { type: "bearer" })
    .expect(200);
  assert.equal(me.body.role, "student");
  const user = await User.findOne({ email }).orFail();
  const expired = await Session.updateOne(
    { userId: user._id },
    { $set: { expiresAt: new Date(Date.now() - 1000) } },
  );
  assert.equal(expired.modifiedCount, 1);
  await client.get("/api/auth/me").auth(token, { type: "bearer" }).expect(401);
  await client.post("/api/auth/refresh").expect(401);
});
