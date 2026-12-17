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
test("essay submission, protected images, manual migration and retry prevention, publication and history", async () => {
  const teacher = await account("teacher", "reviewer"),
    student = await account("student", "writer"),
    stranger = await account("student", "observer"),
    otherTeacher = await account("teacher", "colleague");
  const auth = (token: string) => ({ Authorization: "Bearer " + token });
  const sharp = (await import("sharp")).default,
    png = await sharp({
      create: { width: 2, height: 2, channels: 3, background: "white" },
    })
      .png()
      .toBuffer();
  await request(app)
    .post("/api/images")
    .set(auth(teacher))
    .type("image/png")
    .send(Buffer.from("invalid"))
    .expect(400);
  const image = (
    await request(app)
      .post("/api/images")
      .set(auth(teacher))
      .type("image/png")
      .send(png)
      .expect(200)
  ).body.id;
  const question = {
    type: "essay",
    points: 4,
    text: "Giải thích $x^2$ [[ảnh:" + image + "]]",
    options: [],
    correct: [],
    explanation: "",
    essay: {
      instructions: "Lập luận",
      reference: "private sample",
      rubric: [{ name: "Lập luận", maxScore: 4 }],
      ai: true,
      allowImage: true,
      limit: 4000,
      strictness: "tiêu chuẩn",
    },
  };
  const exam = (
    await request(app)
      .post("/api/exams")
      .set(auth(teacher))
      .send({
        title: "Essay check",
        description: "",
        instructions: "",
        duration: 30,
        startAt: null,
        endAt: null,
        maxScore: 10,
        passScore: 5,
        examType: "public",
        classIds: [],
        settings: {
          allowGuest: false,
          attemptLimit: 1,
          shuffleQuestions: false,
          shuffleAnswers: false,
          showScore: true,
          showCorrect: true,
          showExplanation: false,
          allowReview: true,
        },
        questions: [
          question,
          {
            type: "single",
            text: "Chọn số chẵn",
            options: ["2", "3"],
            correct: [0],
            points: 1,
            explanation: "ẩn",
            topic: "Số học",
          },
        ],
      })
      .expect(201)
  ).body;
  await request(app)
    .post("/api/exams/" + exam._id + "/publish")
    .set(auth(teacher))
    .expect(200);
  const run = (
    await request(app)
      .post("/api/exams/" + exam._id + "/start")
      .set(auth(student))
      .expect(200)
  ).body._id;
  const path = "/api/attempts/" + run;
  const view = (await request(app).get(path).set(auth(student)).expect(200))
    .body;
  assert.ok(!JSON.stringify(view).includes("private sample"));
  assert.equal(view.questions[0].essay, undefined);
  await request(app)
    .get("/api/images/" + image + "?attemptId=" + run)
    .set(auth(student))
    .expect(200);
  await request(app)
    .get("/api/images/" + image + "?attemptId=" + run)
    .set(auth(stranger))
    .expect(404);
  const attachment = (
    await request(app)
      .post("/api/images")
      .query({ attemptId: run, index: 0 })
      .set(auth(student))
      .type("image/png")
      .send(png)
      .expect(200)
  ).body.id;
  await request(app)
    .patch(path + "/answers")
    .set(auth(student))
    .send({
      revision: 0,
      answers: ["$x$ [[ảnh:" + attachment + "]]", [1]],
      flags: [],
    })
    .expect(200);
  await request(app)
    .post(path + "/submit")
    .set(auth(student))
    .expect(200);
  await request(app)
    .post(path + "/submit")
    .set(auth(student))
    .expect(200);
  await request(app)
    .get(path + "/result")
    .set(auth(stranger))
    .expect(404);
  assert.equal(
    (
      await request(app)
        .get(path + "/result")
        .set(auth(student))
    ).body.score,
    undefined,
  );
  const review = "/api/essays/" + run;
  await request(app).get(review).set(auth(otherTeacher)).expect(404);
  await request(app).get(review).set(auth(student)).expect(403);
  const { Attempt } = await import("../src/models/index.js");
  const detail = (await request(app).get(review).set(auth(teacher)).expect(200))
    .body;
  assert.equal(detail.essays[0].status, "pending");
  assert.equal(detail.essays[0].queued, false);
  await request(app)
    .patch(review)
    .set(auth(teacher))
    .send({ index: 0, revision: detail.revision, action: "retry" })
    .expect(400);
  const pending = (
    await request(app)
      .get(path + "/result")
      .set(auth(student))
  ).body;
  assert.equal(pending.score, undefined);
  assert.equal(pending.questions[0].essay, undefined);
  assert.equal(pending.questions[0].correct, undefined);
  assert.doesNotMatch(JSON.stringify(pending), /private sample|rubric/);
  assert.ok(!JSON.stringify(pending).includes("suggestion"));
  await request(app)
    .patch(review)
    .set(auth(teacher))
    .send({
      index: 0,
      revision: detail.revision,
      action: "finalize",
      score: 5,
      feedback: "",
    })
    .expect(400);
  const final = {
    index: 0,
    revision: detail.revision,
    action: "finalize",
    score: 3.5,
    feedback: "Điểm đã duyệt",
  };
  await request(app).patch(review).set(auth(teacher)).send(final).expect(200);
  await request(app).patch(review).set(auth(teacher)).send(final).expect(409);
  const result = (
    await request(app)
      .get(path + "/result")
      .set(auth(student))
  ).body;
  assert.equal(result.score, 7);
  assert.doesNotMatch(
    JSON.stringify(result),
    /private sample|rubric|suggestion/,
  );
  assert.equal(result.essays[0].teacherFeedback, final.feedback);
  assert.equal(
    (await request(app).get("/api/attempts/history").set(auth(student))).body
      .items[0].score,
    7,
  );
  assert.equal(
    (await request(app).get("/api/attempts/history").set(auth(stranger))).body
      .total,
    0,
  );
  await request(app)
    .post("/api/bookmarks/" + run)
    .set(auth(student))
    .send({ index: 1 })
    .expect(200);
  const notebook = (
    await request(app).get("/api/bookmarks").set(auth(student)).expect(200)
  ).body;
  assert.equal(notebook.total, 1);
  assert.equal(notebook.items[0].explanation, undefined);
  assert.equal(
    (
      await request(app)
        .get("/api/statistics/student/topics")
        .set(auth(student))
    ).body.topics[0].hits,
    0,
  );
  await Attempt.updateOne(
    { _id: run },
    {
      $set: {
        "settings.showScore": false,
        "settings.showCorrect": false,
        "settings.allowReview": false,
      },
    },
  );
  const hidden = (
    await request(app)
      .get(path + "/result")
      .set(auth(student))
      .expect(200)
  ).body;
  assert.equal(hidden.score, undefined);
  assert.equal(hidden.questions, undefined);
  assert.equal(hidden.objectivePoints, undefined);
  assert.equal(hidden.essays[0].teacherScore, undefined);
  assert.equal(hidden.essays[0].teacherFeedback, undefined);
  const closed = (await request(app).get(path).set(auth(student)).expect(200))
    .body;
  assert.deepEqual(closed.questions, []);
  assert.deepEqual(closed.answers, []);
  const history = (
    await request(app)
      .get("/api/attempts/history?sort=score")
      .set(auth(student))
      .expect(200)
  ).body;
  assert.equal(history.items[0].score, undefined);
  const insights = (
    await request(app)
      .get("/api/statistics/student/topics")
      .set(auth(student))
      .expect(200)
  ).body;
  assert.deepEqual(insights.trend, []);
  assert.deepEqual(insights.topics, []);
  assert.equal(
    (await request(app).get("/api/bookmarks").set(auth(student)).expect(200))
      .body.total,
    0,
  );
  await checkMigration(run, teacher);
  const saved = await Attempt.findById(run);
  assert.equal(saved!.score, 7);
  assert.equal(saved!.essays![0].teacherFeedback, final.feedback);
});

async function checkMigration(run: string, teacher: string) {
  const { Attempt } = await import("../src/models/index.js");
  const { processEssay } = await import("../src/services/essays.js");
  const { finish, result } = await import("../src/services/attempts.js");
  const source = (await Attempt.findById(run).lean())!;
  const question = source.questions[0];
  const create = async (ordinal: number, essayGrading: "gemini" | "teacher") =>
    finish(
      await Attempt.create({
        ...source,
        _id: undefined,
        ordinal,
        status: "active",
        score: undefined,
        essays: undefined,
        sections: [],
        questions: [question, question],
        answers: ["a", "b"],
        settings: { ...source.settings, essayGrading, showScore: true },
      }),
    );
  const manual = await create(2, "teacher");
  assert.ok(manual.essays!.every((e) => !e.queued));
  const auto = await create(3, "gemini");
  assert.ok(auto.essays!.every((e) => !e.queued && e.status === "pending"));
  const at = new Date();
  const finalized = [2, 4].map((score, index) => ({
    index,
    status: "finalized",
    queued: false,
    tries: 1,
    gradedBy: "gemini",
    finalizedAt: at,
    finalScore: score,
    history: [{ score, feedback: "Đã chấm", by: "gemini", at }],
  }));
  await Attempt.updateOne(
    { _id: auto._id },
    { $set: { essays: finalized, score: 7.5 } },
  );
  for (const status of ["pending", "failed", "grading"]) {
    await Attempt.updateOne(
      { _id: manual._id },
      {
        $set: {
          essays: [
            finalized[0],
            {
              ...manual.essays![1],
              status,
              queued: status !== "failed",
              lease: "old",
              error: "timeout",
            },
          ],
        },
      },
    );
    await Promise.all([processEssay(), processEssay()]);
    const migrated = (await Attempt.findById(manual._id))!;
    assert.deepEqual(migrated.essays![0], finalized[0]);
    const waiting = migrated.essays![1];
    assert.equal(waiting.status, "pending");
    assert.equal(waiting.queued, false);
    assert.equal(waiting.lease, undefined);
    assert.equal(waiting.error, undefined);
    await processEssay();
    assert.equal(
      (await Attempt.findById(manual._id))!.revision,
      migrated.revision,
    );
  }
  const graded = (await Attempt.findById(auto._id))!;
  assert.equal(graded.score, 7.5);
  assert.ok(
    graded.essays!.every(
      (e) =>
        e.status === "finalized" &&
        e.history.length === 1 &&
        e.gradedBy === "gemini" &&
        e.teacherScore === undefined,
    ),
  );
  assert.equal((await result(graded, false)).essays![0].feedback, undefined);
  await request(app)
    .patch("/api/essays/" + auto._id)
    .auth(teacher, { type: "bearer" })
    .send({
      index: 0,
      action: "finalize",
      score: 3,
      feedback: "Đã xem lại",
      revision: graded.revision,
    })
    .expect(200);
  const updated = (await Attempt.findById(auto._id))!;
  assert.equal(updated.score, 8.75);
  assert.deepEqual(
    updated.essays![0].history.map((h) => h.by),
    ["gemini", graded.teacherId],
  );
}
