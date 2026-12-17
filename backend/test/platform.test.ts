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
test("registration, session rotation, revocation and role checks", async () => {
  await request(app)
    .post("/api/auth/register")
    .send({ role: "admin" })
    .expect(400);
  const student = await account("student", "session");
  await request(app)
    .post("/api/classes")
    .auth(student, { type: "bearer" })
    .send({ name: "invalid" })
    .expect(403);
  const agent = request.agent(app);
  await agent
    .post("/api/auth/login")
    .send({ email: "session@example.org", password: "test-fixture-only" })
    .expect(200);
  const refresh = await agent.post("/api/auth/refresh").expect(200);
  await agent.post("/api/auth/logout").expect(200);
  await request(app)
    .get("/api/auth/me")
    .auth(refresh.body.accessToken, { type: "bearer" })
    .expect(401);
});
test("class enrollment, exam permissions, snapshot, grading, reports and export", async () => {
  const teacher = await account("teacher", "teacher"),
    other = await account("teacher", "other"),
    student = await account("student", "learner");
  const draftPath = "/api/author-drafts/new";
  const auth = { type: "bearer" as const };
  await request(app).get(draftPath).auth(student, auth).expect(403);
  const snapshot = JSON.stringify({
    data: { title: "FOXTEST", questions: [] },
  });
  const first = await request(app)
    .put(draftPath)
    .auth(teacher, auth)
    .send({ revision: null, snapshot })
    .expect(200);
  const isolated = await request(app)
    .get(draftPath)
    .auth(other, auth)
    .expect(200);
  assert.equal(isolated.body.revision, null);
  const revision = first.body.revision;
  const writes = await Promise.all(
    [1, 2].map((n) =>
      request(app)
        .put(draftPath)
        .auth(teacher, auth)
        .send({
          revision,
          snapshot: JSON.stringify({
            data: { title: "FOXTEST " + n, questions: [] },
          }),
        }),
    ),
  );
  assert.deepEqual(writes.map((r) => r.status).sort(), [200, 409]);
  await request(app)
    .delete(draftPath)
    .query({ revision })
    .auth(teacher, auth)
    .expect(409);
  const latest = await request(app)
    .get(draftPath)
    .auth(teacher, auth)
    .expect(200);
  assert.equal(
    latest.body.revision,
    writes.find((r) => r.status === 200)!.body.revision,
  );
  await request(app)
    .delete(draftPath)
    .query({ revision: latest.body.revision })
    .auth(teacher, auth)
    .expect(200);
  const c = (
    await request(app)
      .post("/api/classes")
      .auth(teacher, { type: "bearer" })
      .send({ name: "Toán" })
      .expect(201)
  ).body;
  await request(app)
    .patch("/api/classes/" + c._id)
    .auth(other, { type: "bearer" })
    .send({ name: "denied" })
    .expect(404);
  const settings = {
    allowGuest: false,
    attemptLimit: 1,
    shuffleQuestions: false,
    shuffleAnswers: false,
    showScore: true,
    showCorrect: false,
    showExplanation: false,
    allowReview: true,
  };
  const exam = (
    await request(app)
      .post("/api/exams")
      .auth(teacher, { type: "bearer" })
      .send({
        title: "Toán",
        description: "",
        instructions: "",
        duration: 30,
        startAt: null,
        endAt: null,
        maxScore: 10,
        passScore: 5,
        examType: "class",
        classIds: [c._id],
        settings,
        questions: [
          {
            text: "1+1?",
            options: ["2", "3"],
            correct: [0],
            points: 1,
            type: "single",
            explanation: "hai",
          },
        ],
      })
      .expect(201)
  ).body;
  const path = "/api/exams/" + exam._id;
  await request(app)
    .get("/api/author-drafts/" + exam._id)
    .auth(other, auth)
    .expect(404);
  await request(app)
    .get("/api/author-drafts/" + exam._id)
    .auth(teacher, auth)
    .expect(200);
  // Add metadata to an exam created by the previous client format.
  const {
    title,
    description,
    instructions,
    duration,
    startAt,
    endAt,
    maxScore,
    passScore,
    examType,
    classIds,
    questions,
  } = exam;
  const metadata = { gradeLevel: "12", subject: "Toán", purpose: "Ôn tập" };
  const updated = await request(app)
    .patch(path)
    .auth(teacher, { type: "bearer" })
    .send({
      title,
      description,
      instructions,
      duration,
      startAt: startAt ?? null,
      endAt: endAt ?? null,
      maxScore,
      passScore,
      examType,
      classIds,
      questions,
      settings,
      ...metadata,
    })
    .expect(200);
  const copy = await request(app)
    .post(path + "/copy")
    .auth(teacher, { type: "bearer" })
    .expect(200);
  for (const [key, value] of Object.entries(metadata)) {
    assert.equal(updated.body[key], value);
    assert.equal(copy.body[key], value);
  }

  await request(app)
    .post(path + "/publish")
    .auth(teacher, { type: "bearer" })
    .expect(200);
  await request(app)
    .post(path + "/start")
    .send({ consent, guestName: "Khách thử" })
    .expect(403);
  await request(app)
    .post(path + "/start")
    .auth(student, { type: "bearer" })
    .expect(403);
  await request(app)
    .post("/api/classes/join")
    .auth(student, { type: "bearer" })
    .send({ code: c.joinCode })
    .expect(200);
  await request(app)
    .post("/api/classes/join")
    .auth(student, { type: "bearer" })
    .send({ code: c.joinCode })
    .expect(409);
  const run =
    "/api/attempts/" +
    (
      await request(app)
        .post(path + "/start")
        .auth(student, { type: "bearer" })
        .expect(200)
    ).body._id;
  const data = (
    await request(app).get(run).auth(student, { type: "bearer" }).expect(200)
  ).body;
  assert.equal(data.questions[0].correct, undefined);
  await request(app)
    .patch(run + "/answers")
    .auth(student, { type: "bearer" })
    .send({ revision: 0, answers: [[0]], flags: [], score: 10 })
    .expect(400);
  await request(app)
    .patch(run + "/answers")
    .auth(student, { type: "bearer" })
    .send({ revision: 0, answers: [[0]], flags: [] })
    .expect(200);
  await request(app)
    .patch(run + "/answers")
    .auth(student, { type: "bearer" })
    .send({ revision: 0, answers: [[1]], flags: [] })
    .expect(409);
  await request(app)
    .post(run + "/submit")
    .auth(student, { type: "bearer" })
    .expect(200);
  const result = (
    await request(app)
      .get(run + "/result")
      .auth(student, { type: "bearer" })
      .expect(200)
  ).body;
  assert.equal(result.score, 10);
  await request(app)
    .post(run + "/submit")
    .auth(student, { type: "bearer" })
    .expect(200);
  const repeated = await request(app)
    .get(run + "/result")
    .auth(student, { type: "bearer" })
    .expect(200);
  assert.equal(repeated.body.submittedAt, result.submittedAt);
  assert.equal(repeated.body.score, result.score);
  assert.equal(result.questions[0].correct, undefined);
  await request(app)
    .get(run + "/result")
    .auth(other, { type: "bearer" })
    .expect(404);
  await request(app)
    .post(path + "/start")
    .auth(student, { type: "bearer" })
    .expect(409);
  assert.equal(
    (
      await request(app)
        .get("/api/statistics/teacher")
        .auth(teacher, { type: "bearer" })
        .expect(200)
    ).body.average,
    10,
  );
  await request(app)
    .get("/api/results/export")
    .auth(teacher, { type: "bearer" })
    .expect(200);
});
test("folder ownership, public sections, independent guest identities and ranking visibility", async () => {
  const teacher = await account("teacher", "libraryowner"),
    other = await account("teacher", "libraryother");
  const api = request(app);
  const folder = (
    await api
      .post("/api/folders")
      .auth(teacher, { type: "bearer" })
      .send({ name: "Thi thử" })
      .expect(200)
  ).body._id;
  const settings = {
    allowGuest: true,
    attemptLimit: 2,
    shuffleQuestions: true,
    shuffleAnswers: true,
    sectionOrder: "group",
    hideSections: true,
    restartNumbers: true,
    shareRanking: true,
    showScore: true,
    showCorrect: true,
    allowReview: true,
    showExplanation: true,
  };
  const payload = {
    title: "Theo phần",
    description: "",
    instructions: "",
    duration: 15,
    startAt: null,
    endAt: null,
    maxScore: 10,
    passScore: 5,
    examType: "public",
    classIds: [],
    settings,
    sections: [
      { title: "Đầu", count: 1, group: "A" },
      { title: "Giữa", count: 1, group: "" },
      { title: "Cuối", count: 1, group: "A" },
    ],
    questions: ["Đầu", "Giữa", "Cuối"].map((text) => ({
      text,
      type: "multiple",
      points: 2,
      explanation: "ok",
      options: ["một", "hai", "ba"],
      correct: [0, 2],
    })),
  };
  const exam = (
      await api
        .post("/api/exams?folder=" + folder)
        .auth(teacher, { type: "bearer" })
        .send(payload)
        .expect(201)
    ).body,
    path = "/api/exams/" + exam._id;
  assert.equal(
    (
      await api
        .get("/api/library?folder=" + folder)
        .auth(teacher, { type: "bearer" })
    ).body.exams[0]._id,
    exam._id,
  );
  await api
    .post("/api/library/move")
    .auth(other, { type: "bearer" })
    .send({ ids: [exam._id], folderId: null })
    .expect(404);
  await api
    .patch("/api/folders/" + folder)
    .auth(other, { type: "bearer" })
    .send({ name: "Khác" })
    .expect(404);
  const relocated = (
    await api
      .post("/api/folders")
      .auth(teacher, { type: "bearer" })
      .send({ name: "Khác" })
      .expect(200)
  ).body._id;
  await api
    .patch("/api/folders/" + folder)
    .auth(teacher, { type: "bearer" })
    .send({ name: "Đề đã soạn" })
    .expect(200);
  const copied = (
    await api
      .post(path + "/copy")
      .auth(teacher, { type: "bearer" })
      .expect(200)
  ).body;
  assert.deepEqual(copied.sections, exam.sections);
  assert.equal(copied.settings.shareRanking, true);
  for (const destination of [relocated, folder]) {
    await api
      .post("/api/library/move")
      .auth(teacher, { type: "bearer" })
      .send({ ids: [exam._id, copied._id], folderId: destination })
      .expect(200);
    const content = (
      await api
        .get("/api/library?folder=" + destination + "&limit=1&page=2")
        .auth(teacher, { type: "bearer" })
        .expect(200)
    ).body;
    assert.equal(content.total, 2);
    assert.equal(content.exams.length, 1);
  }
  await api
    .delete("/api/folders/" + folder)
    .auth(teacher, { type: "bearer" })
    .expect(200);
  assert.ok(
    (
      await api.get("/api/library").auth(teacher, { type: "bearer" })
    ).body.exams.some((e: { _id: string }) => e._id === exam._id),
  );
  await api
    .post(path + "/publish")
    .auth(teacher, { type: "bearer" })
    .expect(200);
  const board = path + "/leaderboard",
    guest = request.agent(app),
    second = request.agent(app);
  await guest
    .post(path + "/start")
    .send({ consent, guestName: " " })
    .expect(400);
  await api.get(board).expect(403);
  async function take(agent: typeof guest, name: string, perfect: boolean) {
    const id = (
        await agent
          .post(path + "/start")
          .send({ consent, guestName: name })
          .expect(200)
      ).body._id,
      attempt = "/api/attempts/" + id;
    const { body: run } = await agent.get(attempt).expect(200);
    assert.equal(run.name, name);
    assert.equal(run.questions[1].text, "Giữa");
    assert.ok(run.sections.every((s: { title: string }) => s.title === ""));
    assert.deepEqual((await agent.get(attempt)).body.questions, run.questions);
    await agent
      .patch(attempt + "/answers")
      .send({
        answers: run.questions.map((q: { options: string[] }) =>
          perfect ? q.options.flatMap((v, i) => (v === "hai" ? [] : [i])) : [],
        ),
        flags: [],
        revision: 0,
      })
      .expect(200);
    await agent.post(attempt + "/submit").expect(200);
    const result = (await agent.get(attempt + "/result")).body;
    assert.equal(result.score, perfect ? 10 : 0);
    assert.deepEqual(result.sections, run.sections);
  }
  await take(guest, "An An", true);
  await take(guest, "Đổi tên", false);
  await take(second, "An An", true);
  await guest
    .post(path + "/start")
    .send({ consent, guestName: "Tên khác" })
    .expect(409);
  const result = (await guest.get(board).expect(200)).body;
  assert.equal(result.total, 2);
  assert.deepEqual(
    result.items.map((r: { name: string }) => r.name),
    ["An An", "An An"],
  );
  assert.deepEqual(Object.keys(result.items[0]).sort(), [
    "durationMs",
    "name",
    "rank",
    "score",
  ]);
  assert.ok(result.items[0].durationMs <= result.items[1].durationMs);
  await api
    .patch(path)
    .auth(teacher, { type: "bearer" })
    .send({ ...payload, settings: { ...settings, shareRanking: false } })
    .expect(200);
  await guest.get(board).expect(403);
  await api.get(board).auth(teacher, { type: "bearer" }).expect(200);
  await api
    .patch(path)
    .auth(teacher, { type: "bearer" })
    .send({ ...payload, settings: { ...settings, showScore: false } })
    .expect(200);
  await guest.get(board).expect(403);
});

test("mixed answers, private keys, trash and restore with original history", async () => {
  const teacher = await account("teacher", "wordauthor"),
    other = await account("teacher", "outsider");
  const body = {
    title: "Mixed exam",
    description: "",
    instructions: "",
    duration: 10,
    startAt: null,
    endAt: null,
    maxScore: 1.5,
    passScore: 0.5,
    examType: "public",
    classIds: [],
    settings: {
      scoring: "direct",
      allowGuest: true,
      attemptLimit: 1,
      shuffleQuestions: false,
      shuffleAnswers: false,
      showScore: true,
      showCorrect: true,
      allowReview: true,
      showExplanation: true,
    },
    questions: [
      {
        type: "short",
        text: "Half",
        options: [],
        correct: [],
        points: 0.5,
        accepted: ["1/2"],
      },
      {
        type: "boolean",
        text: "Evaluate",
        options: ["one", "two", "three", "four"],
        correct: [0, 2],
        points: 1,
      },
    ],
  };
  const folder = (
    await request(app)
      .post("/api/folders")
      .auth(teacher, { type: "bearer" })
      .send({ name: "Temporary" })
      .expect(200)
  ).body;
  const created = await request(app)
    .post("/api/exams?folder=" + folder._id)
    .auth(teacher, { type: "bearer" })
    .send(body)
    .expect(201);
  const path = "/api/exams/" + created.body._id;
  await request(app)
    .post(path + "/publish")
    .auth(teacher, { type: "bearer" })
    .expect(200);
  const g = request.agent(app),
    run =
      "/api/attempts/" +
      (
        await g
          .post(path + "/start")
          .send({ consent, guestName: "Thí sinh" })
          .expect(200)
      ).body._id;
  const view = (await g.get(run).expect(200)).body;
  assert.ok(
    view.questions.every(
      (q: Record<string, unknown>) =>
        !("grading" in q) &&
        !("accepted" in q) &&
        !("correct" in q) &&
        !("explanation" in q),
    ),
  );
  await g
    .post(run + "/practice")
    .send({ action: "check", index: 0, answer: "0,5" })
    .expect(403);
  await request(app).delete(path).auth(other, { type: "bearer" }).expect(404);
  await request(app).delete(path).auth(teacher, { type: "bearer" }).expect(200);
  await request(app)
    .post(path + "/start")
    .send({ consent, guestName: "Guest two" })
    .expect(404);
  await request(app)
    .post(path + "/publish")
    .auth(teacher, { type: "bearer" })
    .expect(404);
  await g
    .patch(run + "/answers")
    .send({ revision: 0, answers: ["0.5", [1, 2, 5, 7]], flags: [] })
    .expect(200);
  await g.post(run + "/submit").expect(200);
  assert.equal((await g.get(run + "/result").expect(200)).body.score, 1);
  await request(app)
    .delete("/api/folders/" + folder._id)
    .auth(teacher, { type: "bearer" })
    .expect(200);
  await request(app)
    .post(path + "/restore")
    .auth(other, { type: "bearer" })
    .expect(404);
  const restored = (
    await request(app)
      .post(path + "/restore")
      .auth(teacher, { type: "bearer" })
      .expect(200)
  ).body;
  assert.equal(restored.status, "draft");
  assert.equal(restored.folderId, null);
  assert.equal((await g.get(run + "/result").expect(200)).body.score, 1);
});

test("registration email, profile lock, one-time codes, links and password recovery", async (t) => {
  const { env } = await import("../src/config/env.js");
  const { User } = await import("../src/models/index.js");
  const { default: nodemailer } = await import("nodemailer");
  const outbox: { to: string; text: string }[] = [];
  const original = { SMTP_URL: env.SMTP_URL, MAIL_FROM: env.MAIL_FROM };
  env.SMTP_URL = "smtps://test:fixture@localhost:465";
  env.MAIL_FROM = "FoxExam <test@example.test>";
  const mail = t.mock.method(nodemailer, "createTransport", () => ({
    async sendMail(msg: { to: string; text: string }) {
      outbox.push(msg);
    },
  }));
  t.after(() => {
    Object.assign(env, original);
    mail.mock.restore();
  });
  const email = "confirmation@example.org",
    nextEmail = "changed@example.org";
  const password = "fixture-password-1",
    nextPassword = "fixture-password-2";
  const auth = (p: string, address = email, secret = password) =>
    request(app).post(p).send({ email: address, password: secret });
  const register = await request(app)
    .post("/api/auth/register")
    .send({
      consent,
      email,
      password,
      confirmPassword: password,
      fullName: "Xác minh mail",
      role: "student",
    })
    .expect(201);
  assert.equal(register.body.verificationSent, true);
  assert.equal(outbox[0].to, email);
  function proof(i: number) {
    return {
      code: outbox[i].text.match(/Mã xác thực: ([0-9]{6})/)![1],
      link: new URL(outbox[i].text.match(/https?:\/\/[^\s]+/)![0]),
    };
  }
  const access = (await auth("/api/auth/login").expect(200)).body.accessToken;
  await request(app)
    .get("/api/auth/me")
    .auth(access, { type: "bearer" })
    .expect(200);
  await request(app)
    .patch("/api/users/profile")
    .auth(access, { type: "bearer" })
    .send({ fullName: "Bị khóa" })
    .expect(403);
  await request(app)
    .patch("/api/users/change-password")
    .auth(access, { type: "bearer" })
    .send({ currentPassword: password, password: nextPassword })
    .expect(403);
  await request(app)
    .post("/api/users/resend-verification")
    .auth(access, { type: "bearer" })
    .expect(429);
  const first = proof(0),
    wrong = first.code === "000000" ? "000001" : "000000";
  for (let i = 0; i < 5; i++)
    await request(app)
      .post("/api/users/verify-email")
      .send({ email, code: wrong, purpose: "verify" })
      .expect(400);
  await request(app)
    .post("/api/users/verify-email")
    .send({ email, code: first.code, purpose: "verify" })
    .expect(400);
  await User.updateOne(
    { email },
    { $set: { "emailConfirmation.sentAt": new Date(0) } },
  );
  await request(app)
    .post("/api/users/resend-verification")
    .auth(access, { type: "bearer" })
    .expect(200);
  await request(app)
    .post("/api/users/verify-email")
    .send({ token: first.link.hash.slice(1), purpose: "verify" })
    .expect(400);
  const confirmed = proof(1);
  await request(app)
    .post("/api/users/verify-email")
    .send({ email, code: confirmed.code, purpose: "verify" })
    .expect(200);
  await request(app)
    .post("/api/users/verify-email")
    .send({ token: confirmed.link.hash.slice(1), purpose: "verify" })
    .expect(400);
  const prof = await request(app)
    .patch("/api/users/profile")
    .auth(access, { type: "bearer" })
    .send({ fullName: "Cập nhật được", email: nextEmail })
    .expect(200);
  assert.equal(prof.body.email, email);
  assert.equal(outbox[2].to, nextEmail);
  const change = proof(2);
  await request(app)
    .post("/api/users/verify-email")
    .send({ token: change.link.hash.slice(1), purpose: "change" })
    .expect(200);
  await request(app)
    .get("/api/auth/me")
    .auth(access, { type: "bearer" })
    .expect(401);
  async function requestRecovery(address: string) {
    return (
      await request(app)
        .post("/api/auth/forgot-password")
        .send({ email: address })
        .expect(200)
    ).body;
  }
  assert.deepEqual(
    await requestRecovery("unknown@example.org"),
    await requestRecovery(nextEmail),
  );
  for (let i = 0; i < 40 && outbox.length < 4; i++)
    await new Promise((resolve) => setTimeout(resolve, 25));
  const recovery = proof(3);
  const accessBeforeReset = (
    await auth("/api/auth/login", nextEmail).expect(200)
  ).body.accessToken;
  await request(app)
    .post("/api/auth/reset-password")
    .send({ email: nextEmail, code: recovery.code, password: nextPassword })
    .expect(200);
  await request(app)
    .post("/api/auth/reset-password")
    .send({ token: recovery.link.hash.slice(1), password })
    .expect(400);
  await request(app)
    .get("/api/auth/me")
    .auth(accessBeforeReset, { type: "bearer" })
    .expect(401);
  await auth("/api/auth/login", nextEmail).expect(401);
  await auth("/api/auth/login", nextEmail, nextPassword).expect(200);
});
