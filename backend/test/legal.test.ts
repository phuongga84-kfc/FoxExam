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

const registration = {
  fullName: "Test Student",
  email: "legal@example.org",
  role: "student",
  password: "test-password",
  confirmPassword: "test-password",
};
const invalid = [
  undefined,
  ...["adult", "terms", "privacy"].map((field) => ({
    ...consent,
    [field]: false,
  })),
  { ...consent, adult: "true" },
  { ...consent, termsVersion: "0.9" },
  { ...consent, privacyVersion: "0.9" },
  { ...consent, acceptedAt: new Date(0) },
];
async function publishedExam() {
  const { Exam } = await import("../src/models/index.js");
  return await Exam.create({
    teacherId: "owner",
    title: "Guest test",
    examType: "public",
    status: "published",
    duration: 1,
    maxScore: 10,
    passScore: 5,
    settings: {
      allowGuest: true,
      attemptLimit: 0,
      shuffleQuestions: true,
      shuffleAnswers: true,
      showScore: false,
      showCorrect: false,
      allowReview: false,
      showExplanation: false,
    },
    questions: [
      {
        text: "Pick",
        type: "multiple",
        points: 2,
        options: ["a", "b", "c"],
        correct: [0, 1],
      },
    ],
  });
}
test("registration requires all declarations and current versions, and logs only server-stamped consent", async () => {
  const { User } = await import("../src/models/index.js");
  for (const value of invalid) {
    await request(app)
      .post("/api/auth/register")
      .send({ ...registration, consent: value })
      .expect(400);
  }
  assert.equal(await User.countDocuments({ email: registration.email }), 0);
  const before = Date.now();
  const response = await request(app)
    .post("/api/auth/register")
    .send({ ...registration, consent })
    .expect(201);
  assert.equal(response.body.consentRequired, false);
  assert.equal(response.body.consents, undefined);
  const user = await User.findOne({ email: registration.email }).select(
    "+consents",
  );
  const entry = user!.consents![0];
  assert.equal(entry.termsVersion, consent.termsVersion);
  assert.equal(entry.privacyVersion, consent.privacyVersion);
  assert.ok(
    entry.acceptedAt.getTime() >= before &&
      entry.acceptedAt.getTime() <= Date.now(),
  );
  assert.doesNotMatch(
    JSON.stringify(entry),
    /"(ip|userAgent|device|user-agent)":/i,
  );
});
test("legacy account can finish an active attempt and must explicitly accept before other access", async () => {
  const { User } = await import("../src/models/index.js");
  const creds = {
    email: "legacy@example.org",
    password: registration.password,
  };
  await request(app)
    .post("/api/auth/register")
    .send({ ...registration, ...creds, consent })
    .expect(201);
  const login = async () =>
    (await request(app).post("/api/auth/login").send(creds).expect(200)).body;
  const first = await login();
  const e = await publishedExam();
  const start = "/api/exams/" + e._id + "/start";
  const run = (
    await request(app)
      .post(start)
      .auth(first.accessToken, { type: "bearer" })
      .expect(200)
  ).body._id;
  await User.collection.updateOne(
    { email: creds.email },
    { $unset: { consents: 1 } },
  );
  const session = await login();
  assert.equal(session.user.consentRequired, true);
  const auth = { Authorization: "Bearer " + session.accessToken };
  const history = "/api/legal/history",
    accept = "/api/legal/accept";
  const ongoing = "/api/legal/ongoing";
  await request(app).get(ongoing).expect(401);
  const active = (await request(app).get(ongoing).set(auth).expect(200)).body;
  assert.deepEqual(
    active.map((entry: { _id: string }) => entry._id),
    [run],
  );
  assert.equal(active[0].questions, undefined);
  await request(app).get(history).expect(401);
  await request(app).post(accept).send({ consent }).expect(401);
  await request(app).get("/api/classes").set(auth).expect(428);
  await request(app)
    .post("/api/exams/" + (await publishedExam())._id + "/start")
    .set(auth)
    .expect(428);
  assert.equal(
    (await request(app).post(start).set(auth).expect(200)).body._id,
    run,
  );
  const path = "/api/attempts/" + run;
  await request(app).get(path).set(auth).expect(200);
  await request(app)
    .patch(path + "/answers")
    .set(auth)
    .send({ answers: [[0]], flags: [], revision: 0 })
    .expect(200);
  await request(app)
    .post(path + "/submit")
    .set(auth)
    .expect(200);
  for (const value of invalid) {
    await request(app)
      .post(accept)
      .set(auth)
      .send({ consent: value })
      .expect(400);
  }
  assert.deepEqual(
    (await request(app).get(history).set(auth).expect(200)).body,
    [],
  );
  await Promise.all(
    [0, 1, 2].map(async () => {
      const response = await request(app)
        .post(accept)
        .set(auth)
        .send({ consent })
        .expect(200);
      assert.equal(response.body.consentRequired, false);
    }),
  );
  const events = (await request(app).get(history).set(auth).expect(200)).body;
  assert.equal(events.length, 1);
  assert.equal(events[0].termsVersion, "1.0");
  assert.equal(events[0].privacyVersion, "1.0");
  await request(app).get("/api/classes").set(auth).expect(200);
  assert.equal((await login()).user.consentRequired, false);
  assert.deepEqual(
    (await request(app).get(ongoing).set(auth).expect(200)).body,
    [],
  );
  // A superseded version in just one document must not overwrite history.
  for (const key of ["privacyVersion", "termsVersion"]) {
    await User.collection.updateOne(
      { email: creds.email },
      { $set: { ["consents.0." + key]: "0.9" } },
    );
    await request(app).get("/api/classes").set(auth).expect(428);
    await request(app).post(accept).set(auth).send({ consent }).expect(200);
    const log = (await request(app).get(history).set(auth).expect(200)).body;
    assert.equal(log.length, 2);
    assert.equal(log[0][key], "0.9");
    assert.equal(log[1][key], "1.0");
    await User.collection.updateOne(
      { email: creds.email },
      { $pop: { consents: -1 } },
    );
  }
});
test("guest confirmation binds to signed session, permits resume, and is required for every new attempt", async () => {
  const { GuestConsent, Attempt } = await import("../src/models/index.js");
  const e = await publishedExam();
  const guest = request.agent(app);
  const path = "/api/exams/" + e._id + "/start";
  const guestName = "Khách thử";
  const start = (value: unknown) =>
    guest.post(path).send({ guestName, consent: value });
  for (const value of invalid) await start(value).expect(400);
  assert.equal(await GuestConsent.countDocuments(), 0);
  assert.equal(await Attempt.countDocuments({ examId: e._id }), 0);
  const id = (await start(consent).expect(200)).body._id;
  assert.equal((await start(undefined).expect(200)).body._id, id);
  await guest.post("/api/attempts/" + id + "/submit").expect(200);
  await start(undefined).expect(400);
  await start(consent).expect(200);
  const attempt = await Attempt.findById(id);
  const entries = await GuestConsent.find({ guestId: attempt!.guestId }).lean();
  assert.equal(entries.length, 1);
  assert.equal(entries[0].termsVersion, "1.0");
  assert.equal(entries[0].privacyVersion, "1.0");
  assert.ok(entries[0].acceptedAt instanceof Date);
  assert.doesNotMatch(
    JSON.stringify(entries),
    /"(ip|userAgent|device|user-agent)":/i,
  );
  await request(app).post(path).send({ guestName, consent }).expect(200);
  assert.equal(await GuestConsent.countDocuments(), 2);
});
