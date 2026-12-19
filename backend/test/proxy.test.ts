import { test } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { randomBytes } from "node:crypto";

test("proxy isolates clients, auth actions and accounts behind a shared IP", async () => {
  Object.assign(process.env, {
    TRUSTED_PROXY: "loopback",
    JWT_SECRET: randomBytes(48).toString("hex"),
    MONGODB_URI: "mongodb://127.0.0.1/test",
    WEB_ORIGIN: "http://localhost:5173",
    NODE_ENV: "test",
    FOX_BROWSER_TEST: "0",
  });
  const { app } = await import("../src/app.js");
  const send = (ip: string, action = "login", email = "a@example.test") =>
    request(app)
      .post("/api/auth/" + action)
      .set("X-Forwarded-For", ip)
      .send({ email });
  for (let i = 0; i < 40; i++) await send("192.0.2.1").expect(400);
  await send("192.0.2.1").expect(429);
  await send("192.0.2.2").expect(400);
  await send("192.0.2.1", "register").expect(400);
  await send("192.0.2.1", "login", "b@example.test").expect(400);
  assert.equal(app.get("trust proxy fn")("192.0.2.5", 0), false);
});
