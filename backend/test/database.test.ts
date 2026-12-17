import { consent } from "./consent.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { createServer } from "node:net";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";

test("server authenticates with separate credentials and writes to MONGODB_DATABASE", async () => {
  const username = "connection_test";
  const password = randomBytes(18).toString("hex") + "@:/#%$";
  const db = await MongoMemoryServer.create({
    auth: { enable: true, customRootName: username, customRootPwd: password },
  });
  try {
    const listener = createServer().listen(0, "127.0.0.1");
    await once(listener, "listening");
    const address = listener.address();
    assert.ok(address && typeof address === "object");
    await new Promise<void>((resolve) => listener.close(() => resolve()));
    const origin = "http://127.0.0.1:" + address.port;
    const server = spawn(
      process.execPath,
      ["--import", "tsx", "src/server.ts"],
      {
        env: {
          ...process.env,
          NODE_ENV: "test",
          SMTP_URL: "",
          MAIL_FROM: "",
          PORT: String(address.port),
          WEB_ORIGIN: origin,
          JWT_SECRET: randomBytes(40).toString("hex"),
          MONGODB_URI: db.getUri() + "?authSource=admin",
          MONGODB_USERNAME: username,
          MONGODB_PASSWORD: password,
          MONGODB_DATABASE: "foxexam",
        },
        stdio: "ignore",
      },
    );
    try {
      let ready = false;
      for (let i = 0; i < 100 && server.exitCode === null; i++) {
        ready = await fetch(origin + "/api/health")
          .then((r) => r.ok)
          .catch(() => false);
        if (ready) break;
        await new Promise((resolve) => setTimeout(resolve, 150));
      }
      assert.ok(ready, "Backend must connect before serving HTTP");
      const result = await fetch(origin + "/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          consent,
          fullName: "Atlas Test",
          role: "student",
          email: "atlas@example.test",
          password: "fixture-only-123",
          confirmPassword: "fixture-only-123",
        }),
      });
      assert.equal(result.status, 201);
      await mongoose.connect(db.getUri(), {
        authSource: "admin",
        auth: { username, password },
        dbName: "foxexam",
      });
      assert.equal(
        await mongoose.connection
          .collection("users")
          .countDocuments({ email: "atlas@example.test" }),
        1,
      );
    } finally {
      if (server.exitCode === null) {
        const stopped = once(server, "exit");
        server.kill();
        await stopped;
      }
    }
  } finally {
    await mongoose.disconnect();
    await db.stop();
  }
});
