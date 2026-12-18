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
async function account(role: "student" | "teacher", name: string) {
  const credentials = {
    email: name + "@example.org",
    password: "test-fixture-only",
  };
  await request(app)
    .post("/api/auth/register")
    .send({
      consent,
      ...credentials,
      confirmPassword: credentials.password,
      role,
      fullName: name,
    })
    .expect(201);
  return (
    await request(app).post("/api/auth/login").send(credentials).expect(200)
  ).body.accessToken as string;
}
test("Historical tests and essays remain readable, immutable and outside practice analytics", async () => {
  const { Attempt, User, Exam } = await import("../src/models/index.js");
  const token = await account("student", "History"),
    owner = await account("teacher", "Owner");
  const u = await User.findOne({ fullName: "History" }).orFail(),
    t = await User.findOne({ fullName: "Owner" }).orFail();
  const settings = {
    mode: "test",
    showScore: true,
    allowReview: true,
    showCorrect: true,
    showExplanation: true,
    allowGuest: true,
  };
  const questions = [
    {
      type: "essay",
      text: "Historical",
      points: 10,
      options: [],
      correct: [],
      essay: { reference: "PRIVATE" },
    },
  ];
  const old = await Exam.create({
    teacherId: t.id,
    title: "Archive",
    status: "published",
    examType: "public",
    settings,
    questions,
  });
  const row = await Attempt.create({
    examId: old.id,
    name: "Learner",
    userId: u.id,
    actor: "user:" + u.id,
    teacherId: t.id,
    ordinal: 1,
    title: "Archive",
    startedAt: new Date(),
    submittedAt: new Date(),
    status: "submitted",
    settings,
    questions,
    answers: ["Historical answer"],
    score: 8,
    maxScore: 10,
    essays: [
      { status: "finalized", index: 0, finalScore: 8, teacherFeedback: "Good" },
    ],
  });
  const before = await Attempt.collection.findOne({ _id: row.id });
  const student = (path: string) =>
    request(app)
      .get("/api/" + path)
      .auth(token, { type: "bearer" });
  await request(app)
    .post("/api/exams/" + old.id + "/start")
    .auth(token, { type: "bearer" })
    .expect(404);
  await request(app)
    .post("/api/attempts/" + row.id + "/practice")
    .auth(token, { type: "bearer" })
    .send({ action: "skip", index: 0 })
    .expect(403);
  const data = (await student("attempts/" + row.id + "/result").expect(200))
    .body;
  assert.equal(data.score, 8);
  assert.equal(data.questions[0].answer, "Historical answer");
  assert.equal(data.essays[0].feedback, "Good");
  assert.doesNotMatch(JSON.stringify(data), /PRIVATE/);
  assert.equal((await student("attempts/history")).body.items[0].legacy, true);
  assert.equal((await student("smart/profile")).body.completed, 0);
  assert.deepEqual((await student("statistics/student/topics")).body.types, []);
  assert.equal((await student("statistics/student")).body.count, 0);
  assert.equal(
    (
      await request(app)
        .get("/api/results?legacy=1")
        .auth(owner, { type: "bearer" })
    ).body.total,
    1,
  );
  assert.deepEqual(await Attempt.collection.findOne({ _id: row.id }), before);
});

test("Dashboard, topics and notebook use the first check and distinguish skips from mistakes", async () => {
  const teacher = await account("teacher", "Tutor"),
    student = await account("student", "Learner");
  const send = (url: string, body: object = {}, token = student) =>
    request(app)
      .post("/api/" + url)
      .auth(token, { type: "bearer" })
      .send(body);
  const read = async (url: string) =>
    (
      await request(app)
        .get("/api/" + url)
        .auth(student, { type: "bearer" })
        .expect(200)
    ).body;
  const question = {
    type: "short",
    topic: "Numbers",
    options: [],
    correct: [],
    points: 1,
    accepted: ["2"],
  };
  const created = await send(
    "exams",
    {
      title: "Review",
      subject: "Math",
      description: "",
      instructions: "",
      maxScore: 2,
      passScore: 1,
      examType: "public",
      classIds: [],
      settings: {
        allowGuest: false,
        shuffleQuestions: false,
        shuffleAnswers: false,
      },
      questions: [
        { ...question, text: "1+1" },
        { ...question, text: "4/2" },
      ],
    },
    teacher,
  ).expect(201);
  const path = "exams/" + created.body._id;
  await send(path + "/publish", {}, teacher).expect(200);
  const run = "attempts/" + (await send(path + "/start").expect(200)).body._id;
  const url = run + "/practice";
  const op = {
    index: 0,
    action: "check",
    answer: "3",
    sync: {
      id: "a".repeat(32),
      revision: (await read(run)).revision,
      review: false,
    },
  };
  assert.ok((await send(url, op).expect(200)).body.reward);
  assert.equal((await send(url, op).expect(200)).body.reward, undefined);
  const retry = await send(url, {
    index: 0,
    action: "check",
    answer: "2",
  }).expect(200);
  assert.equal(retry.body.reward, undefined);
  await send(url, { ...op, sync: { ...op.sync, id: "b".repeat(32) } }).expect(
    409,
  );
  const active = await read("smart/profile");
  assert.equal(active.active[0].progress, 1);
  assert.equal(active.count, 1);
  await send(url, { index: 0, action: "next" }).expect(200);
  await send(url, { index: 1, action: "skip" }).expect(200);
  const review = await send(url, {
    index: 0,
    action: "check",
    answer: "2",
  }).expect(200);
  assert.equal(review.body.reward, undefined);
  const result = await read(run + "/result");
  assert.equal(result.score, 0);
  assert.deepEqual(result.reviewIndices, [0, 1]);
  const profile = await read("smart/profile");
  assert.equal(profile.completed, 1);
  assert.equal(profile.hits, 0);
  assert.equal(profile.types[0].n, 1);
  assert.equal(profile.library[0].wrong, 1);
  assert.deepEqual((await read("statistics/student/topics")).topics, [
    { label: "Numbers", total: 1, hits: 0, percent: 0 },
  ]);
});
