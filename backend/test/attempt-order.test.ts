import { consent } from "./consent.js";
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import request from "supertest";
import type { Express } from "express";
import sharp from "sharp";

type Client = ReturnType<typeof request.agent>;
type Item = {
  questionId: string;
  optionIds: string[];
  text: string;
  type: string;
  options: string[];
};
type Exam = {
  _id: string;
  title: string;
  questions: (Item & { correct: number[]; accepted?: string[] })[];
  sections: unknown[];
  settings: Record<string, unknown>;
};
let app: Express,
  db: MongoMemoryServer,
  teacher: Client,
  students: Client[],
  image: string;

async function account(name: string, role: "student" | "teacher") {
  const credentials = {
    email: name + "@example.org",
    password: "fixture-password",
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
  const login = await request(app)
    .post("/api/auth/login")
    .send(credentials)
    .expect(200);
  return request
    .agent(app)
    .set("Authorization", "Bearer " + login.body.accessToken);
}
before(async () => {
  db = await MongoMemoryServer.create();
  Object.assign(process.env, {
    NODE_ENV: "test",
    SMTP_URL: "",
    MAIL_FROM: "",
    MONGODB_URI: db.getUri(),
    JWT_SECRET: randomBytes(40).toString("hex"),
    WEB_ORIGIN: "http://localhost:5173",
  });
  app = (await import("../src/app.js")).app;
  await mongoose.connect(db.getUri());
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
  teacher = await account("teacher", "teacher");
  students = await Promise.all(
    Array.from({ length: 5 }, (_, i) => account("student" + i, "student")),
  );
  const png = await sharp({
    create: { width: 64, height: 64, channels: 3, background: "#0055ff" },
  })
    .png()
    .toBuffer();
  image = (
    await teacher.post("/api/images").type("image/png").send(png).expect(200)
  ).body.id;
});
after(async () => {
  await mongoose.disconnect();
  await db?.stop();
});

function fixture(settings: Record<string, unknown> = {}) {
  const common = { points: 1, explanation: "EXPLANATION_PRIVATE" };
  return {
    title: "Đề kiểm thử " + randomBytes(6).toString("hex"),
    description: "",
    instructions: "",
    classIds: [],
    examType: "public",
    duration: 30,
    startAt: null,
    endAt: null,
    maxScore: 10,
    passScore: 5,
    settings: {
      allowGuest: true,
      showScore: true,
      showCorrect: false,
      showExplanation: false,
      allowReview: true,
      ...settings,
    },
    sections: [
      {
        title: "Tính toán",
        count: 2,
        material: "Dùng chung $x=2$ [[ảnh:" + image + "]]",
      },
      { title: "Lựa chọn", count: 2 },
      { title: "Mệnh đề", count: 2 },
      { title: "Trả lời ngắn", count: 1 },
    ],
    questions: [
      {
        ...common,
        type: "single",
        text: "$x^2$ bằng bao nhiêu?",
        options: ["$4$", "$5$", "$6$", "$7$"],
        correct: [0],
      },
      {
        ...common,
        type: "single",
        text: "$x+x$ bằng bao nhiêu?",
        options: ["2", "3", "4", "5"],
        correct: [2],
      },
      {
        ...common,
        type: "single",
        text: "Lựa chọn tổng hợp",
        options: ["Một", "Hai", "Cả A và B đều đúng", "Ba"],
        correct: [2],
      },
      {
        ...common,
        type: "multiple",
        text: "Chọn số chẵn",
        options: ["2", "3", "4", "5"],
        correct: [0, 2],
      },
      {
        ...common,
        type: "boolean",
        text: "Xét từng phép tính",
        options: ["1+1=2", "2+2=5", "3+3=7", "4+4=8"],
        correct: [0, 3],
        shuffleStatements: true,
      },
      {
        ...common,
        type: "boolean",
        text: "Xét dãy",
        options: [
          "Bắt đầu tại 1",
          "Sau đó cộng 2",
          "Tiếp tục cộng 3",
          "Kết quả bằng 6",
        ],
        correct: [0, 1, 2, 3],
      },
      {
        ...common,
        type: "short",
        text: "$1+1$ là?",
        options: [],
        correct: [],
        accepted: ["2"],
      },
    ],
  };
}
const examPath = (exam: Exam) => "/api/exams/" + exam._id;
const runPath = (id: string) => "/api/attempts/" + id;
async function publish(
  settings: Record<string, unknown> = {},
  data = fixture(settings),
): Promise<Exam> {
  const exam = (await teacher.post("/api/exams").send(data).expect(201)).body;
  await teacher.post(examPath(exam) + "/publish").expect(200);
  return (await teacher.get(examPath(exam)).expect(200)).body;
}
const start = (exam: Exam, client = students[0]) =>
  client.post(examPath(exam) + "/start").send({ consent, guestName: "Khách thử" });
async function begin(exam: Exam, client = students[0]): Promise<string> {
  return (await start(exam, client).expect(200)).body._id;
}
const view = async (id: string, client = students[0]) =>
  (await client.get(runPath(id)).expect(200)).body;
const submit = async (id: string, client = students[0]) =>
  (await client.post(runPath(id) + "/submit").expect(200)).body;
const ids = (items: Item[]) => items.map((q) => q.questionId);
const rawOrder = (q: Item) => ({
  questionId: q.questionId,
  optionIds: q.optionIds,
});
type Row = {
  attemptId: string;
  questions: ReturnType<typeof rawOrder>[];
  score: number;
};
async function report(exam: Exam, rows: Row[]) {
  const dir = new URL("../../reports/attempt-api/", import.meta.url);
  await mkdir(dir, { recursive: true });
  await writeFile(
    new URL("orders.json", dir),
    JSON.stringify(
      { examId: exam._id, source: exam.questions.map(rawOrder), rows },
      null,
      2,
    ),
  );
  const lines = [
    "# Thứ tự thực tế trong 10 lượt liên tiếp",
    "",
    "Q1–Q7 là vị trí câu trong đề gốc. Các chữ cái chỉ phương án gốc theo thứ tự hiển thị. Q3 chứa tham chiếu vị trí, Q6 chưa cho phép đảo mệnh đề, Q7 trả lời ngắn. [ID đầy đủ](orders.json).",
    "",
    "| Lượt | Attempt ID | Thứ tự câu và phương án | Điểm |",
    "| --- | --- | --- | --- |",
    ...rows.map(({ attemptId, questions, score }, i) => {
      const order = questions.map((q) => {
        const n = ids(exam.questions).indexOf(q.questionId);
        const options = q.optionIds
          .map((id) => "ABCD"[exam.questions[n].optionIds.indexOf(id)])
          .join("");
        return "Q" + (n + 1) + (options ? " " + options : "");
      });
      return (
        "| " +
        (i + 1) +
        " | " +
        attemptId +
        " | " +
        order.join(" · ") +
        " | " +
        score +
        "/10 |"
      );
    }),
  ];
  await writeFile(new URL("orders.md", dir), lines.join("\n") + "\n");
}

test("TC01,05–08,14–15: 100 independent attempts with stable IDs, new orders, full scores, immutable source and history", async () => {
  const exam = await publish();
  assert.equal(exam.settings.attemptLimit, 0);
  assert.equal(exam.settings.shuffleQuestions, true);
  assert.equal(exam.settings.shuffleAnswers, true);
  const source = exam.questions;
  const original = ids(source);
  assert.equal(new Set(original).size, source.length);
  const attempts = new Set<string>(),
    rows: Row[] = [];
  let previous: Item[] | undefined;
  let firstResult;
  for (let i = 0; i < 100; i++) {
    const id = await begin(exam);
    assert.ok(id && !attempts.has(id));
    attempts.add(id);
    const run = await view(id),
      items: Item[] = run.questions;
    assert.deepEqual(ids(items).sort(), [...original].sort());
    assert.equal(run.sections[0].material, fixture().sections[0].material);
    if (i === 0)
      await students[0]
        .get("/api/images/" + image)
        .query({ attemptId: id })
        .expect(200);
    if (previous) assert.notDeepEqual(ids(items), ids(previous));
    const answers = items.map((q, pos) => {
      const n = original.indexOf(q.questionId),
        src = source[n];
      assert.equal(Math.floor(pos / 2), Math.floor(n / 2));
      assert.equal(q.text, src.text);
      assert.equal(q.type, src.type);
      assert.equal(q.optionIds.length, src.options.length);
      assert.equal(new Set(q.optionIds).size, src.options.length);
      assert.deepEqual([...q.optionIds].sort(), [...src.optionIds].sort());
      assert.deepEqual(
        q.options,
        q.optionIds.map((k) => src.options[src.optionIds.indexOf(k)]),
      );
      if ([2, 5].includes(n)) assert.deepEqual(q.optionIds, src.optionIds);
      else if (previous && q.optionIds.length > 1)
        assert.notDeepEqual(
          q.optionIds,
          previous.find((p) => p.questionId === q.questionId)!.optionIds,
        );
      if (src.type === "short") return src.accepted![0];
      const correct = q.optionIds.map((k) =>
        src.correct.includes(src.optionIds.indexOf(k)),
      );
      return src.type === "boolean"
        ? correct.map((v, j) => 2 * j + Number(v))
        : correct.flatMap((v, j) => (v ? [j] : []));
    });
    await students[0]
      .patch(runPath(id) + "/answers")
      .send({ revision: run.revision, answers, flags: [] })
      .expect(200);
    await submit(id);
    const result = (await students[0].get(runPath(id) + "/result").expect(200))
      .body;
    assert.equal(result.score, 10);
    assert.equal(result.canStart, true);
    assert.equal(result.attemptsUsed, i + 1);
    assert.equal(result.correctCount, source.length);
    if (!i) firstResult = result;
    if (i < 10)
      rows.push({
        attemptId: id,
        questions: items.map(rawOrder),
        score: result.score,
      });
    previous = items;
  }
  const history = (
    await students[0]
      .get("/api/attempts/history")
      .query({ search: exam.title, status: "submitted", limit: 100 })
      .expect(200)
  ).body;
  assert.equal(history.total, 100);
  assert.deepEqual(
    new Set(history.items.map((r: { _id: string }) => r._id)),
    attempts,
  );
  assert.deepEqual(
    (await students[0].get(runPath(rows[0].attemptId) + "/result").expect(200))
      .body,
    { ...firstResult, attemptsUsed: 100 },
  );
  const after = (await teacher.get(examPath(exam)).expect(200)).body;
  for (const field of ["questions", "sections", "settings"] as const)
    assert.deepEqual(after[field], exam[field]);
  if (process.env.FOX_ATTEMPT_REPORT === "1") await report(exam, rows);
});

for (const [tc, attemptLimit] of [
  ["TC02", 1],
  ["TC03", 5],
  ["Limit 10", 10],
] as const) {
  test(
    tc + ": accept " + attemptLimit + " completed attempts and block the next",
    async () => {
      const exam = await publish({ attemptLimit });
      const attempts = new Set<string>();
      for (let i = 0; i < attemptLimit; i++) {
        const id = await begin(exam);
        attempts.add(id);
        if (i === 0) assert.equal(await begin(exam), id);
        await submit(id);
      }
      assert.equal(attempts.size, attemptLimit);
      await start(exam).expect(409);
      assert.equal(
        (await students[0].get(examPath(exam)).expect(200)).body.canStart,
        false,
      );
      const other = await begin(exam, students[1]);
      assert.ok(!attempts.has(other));
    },
  );
}

test("TC04: reject invalid limits and permit values above the old maximum", async () => {
  const { Exam } = await import("../src/models/index.js");
  for (const attemptLimit of [
    -1,
    1.2,
    "1",
    "",
    null,
    false,
    {},
    [],
    Number.MAX_SAFE_INTEGER + 1,
  ]) {
    const result = await teacher
      .post("/api/exams")
      .send(fixture({ attemptLimit }))
      .expect(400);
    assert.match(result.body.message, /attemptLimit/);
    const doc = new Exam({ ...fixture({ attemptLimit }), teacherId: "test" });
    assert.ok(doc.validateSync()?.errors["settings.attemptLimit"]);
  }
  const exam = await publish({ attemptLimit: 101 });
  assert.equal(exam.settings.attemptLimit, 101);
  await teacher
    .patch(examPath(exam))
    .send(fixture({ attemptLimit: -1 }))
    .expect(400);
  assert.equal(
    (await teacher.get(examPath(exam)).expect(200)).body.settings.attemptLimit,
    101,
  );
});

test("TC09: resume the same order, choices and flags and reject stale writes", async () => {
  const exam = await publish();
  const id = await begin(exam),
    initial = await view(id);
  const answers = initial.answers;
  answers[0] = [1];
  const update = { revision: initial.revision, answers, flags: [0, 1] };
  await students[0]
    .patch(runPath(id) + "/answers")
    .send(update)
    .expect(200);
  await students[0]
    .patch(runPath(id) + "/answers")
    .send({ ...update, flags: [] })
    .expect(409);
  assert.equal(await begin(exam), id);
  const restored = await view(id);
  assert.deepEqual(restored.questions, initial.questions);
  assert.deepEqual(restored.answers, answers);
  assert.deepEqual(restored.flags, update.flags);
});
for (const [shuffleQuestions, shuffleAnswers] of [
  [false, true],
  [true, false],
  [false, false],
]) {
  test(
    "TC11–12: shuffleQuestions=" +
      shuffleQuestions +
      ", shuffleAnswers=" +
      shuffleAnswers,
    async () => {
      const exam = await publish({
        attemptLimit: 0,
        shuffleQuestions,
        shuffleAnswers,
      });
      let previous: Item[] | undefined;
      for (let i = 0; i < 3; i++) {
        const id = await begin(exam),
          items: Item[] = (await view(id)).questions;
        if (!shuffleQuestions)
          assert.deepEqual(ids(items), ids(exam.questions));
        else if (previous) assert.notDeepEqual(ids(items), ids(previous));
        for (const q of items) {
          const n = ids(exam.questions).indexOf(q.questionId);
          if (!shuffleAnswers)
            assert.deepEqual(q.optionIds, exam.questions[n].optionIds);
          else if (previous && n === 0)
            assert.notDeepEqual(
              q.optionIds,
              previous.find((p) => p.questionId === q.questionId)!.optionIds,
            );
        }
        await submit(id);
        previous = items;
      }
    },
  );
}

test("TC13,16: five simultaneous students, racing starts, competing saves and repeated submissions", async () => {
  const exam = await publish({ attemptLimit: 1 });
  const ids = await Promise.all(
    students.map(async (client, i) => {
      const starts = await Promise.all(
        Array.from({ length: 4 }, () => begin(exam, client)),
      );
      assert.equal(new Set(starts).size, 1);
      const id = starts[0],
        run = await view(id, client);
      const updates = await Promise.all(
        [0, 1].map((offset) =>
          client.patch(runPath(id) + "/answers").send({
            answers: run.answers,
            flags: [i + offset],
            revision: run.revision,
          }),
        ),
      );
      assert.deepEqual(updates.map((r) => r.status).sort(), [200, 409]);
      const flags = (await view(id, client)).flags;
      assert.deepEqual(flags, [i + updates.findIndex((r) => r.status === 200)]);
      const results = await Promise.all(
        Array.from({ length: 4 }, () => submit(id, client)),
      );
      for (const r of results)
        assert.deepEqual(r, { _id: id, status: "submitted" });
      await start(exam, client).expect(409);
      const history = (
        await client
          .get("/api/attempts/history")
          .query({ search: exam.title })
          .expect(200)
      ).body;
      assert.equal(history.total, 1);
      assert.equal(history.items[0]._id, id);
      return id;
    }),
  );
  assert.equal(new Set(ids).size, 5);
  await students[1].get(runPath(ids[0])).expect(404);
  await students[1].get(runPath(ids[0]) + "/result").expect(404);
});

test("TC17: guest sessions remain separate and student tools are restricted", async () => {
  const exam = await publish({ attemptLimit: 1 });
  const a = request.agent(app),
    b = request.agent(app);
  const id = await begin(exam, a),
    another = await begin(exam, b);
  assert.notEqual(another, id);
  await b.get(runPath(id)).expect(404);
  await b
    .patch(runPath(id) + "/answers")
    .send({})
    .expect(404);
  await b.post(runPath(id) + "/submit").expect(404);
  await students[0].get(runPath(id)).expect(404);
  await a.get("/api/attempts/history").expect(401);
  await a.get("/api/bookmarks").expect(401);
  await a.get("/api/statistics/student/topics").expect(401);
  await submit(id, a);
  await b.get(runPath(id) + "/result").expect(404);
  await start(exam, a).expect(409);
  await start(await publish({ allowGuest: false }), a).expect(403);
});

test("TC18: no test keys, checks or explanations before submission, including essay references", async () => {
  const data = fixture({ showCorrect: true, showExplanation: true });
  const withEssay = {
    ...data,
    sections: [...data.sections, { title: "Tự luận", count: 1 }],
    questions: [
      ...data.questions,
      {
        points: 1,
        text: "Giải thích",
        type: "essay",
        options: [],
        correct: [],
        explanation: "EXPLANATION_PRIVATE",
        essay: {
          instructions: "Trình bày",
          limit: 1000,
          reference: "REFERENCE_PRIVATE",
          rubric: [],
          ai: false,
          strictness: "tiêu chuẩn",
          allowImage: true,
        },
      },
    ],
  };
  const exam = await publish({}, withEssay);
  for (const client of [students[0], request.agent(app)]) {
    const detail = (await client.get(examPath(exam)).expect(200)).body;
    assert.equal(detail.questions, undefined);
    const id = await begin(exam, client),
      run = await view(id, client);
    assert.equal(run.questions.length, 8);
    assert.equal(run.questions.at(-1).allowImage, client === students[0]);
    assert.doesNotMatch(
      JSON.stringify(run),
      /"(correct|correctIds|correctOptionIds|accepted|grading|check|hashes|key|explanation|reference|rubric)"|EXPLANATION_PRIVATE|REFERENCE_PRIVATE/,
    );
    await client.get(runPath(id) + "/result").expect(409);
    await client
      .post(runPath(id) + "/practice")
      .send({ action: "check", index: 0, answer: [0] })
      .expect(403);
  }
});

test("Practice: feedback and explanations for both roles, only students earn rewards", async () => {
  const exam = await publish({
    mode: "practice",
    showCorrect: true,
    showExplanation: true,
  });
  for (const client of [students[1], request.agent(app)]) {
    const id = await begin(exam, client),
      run = await view(id, client);
    const isStudent = client === students[1];
    assert.equal(run.student, isStudent);
    assert.equal(run.canSave, isStudent);
    const first = run.questions[0],
      src = exam.questions.find((q) => q.questionId === first.questionId)!;
    const answer = [first.optionIds.indexOf(src.optionIds[src.correct[0]])];
    const response = await client
      .post(runPath(id) + "/practice")
      .send({ action: "check", index: 0, answer })
      .expect(200);
    assert.equal(response.body.correct, true);
    assert.equal(response.body.explanation, "EXPLANATION_PRIVATE");
    assert.equal(!!response.body.reward, isStudent);
    await client
      .post(runPath(id) + "/practice")
      .send({ action: "next", index: 0 })
      .expect(200);
    const resumed = await view(id, client);
    assert.equal(resumed.practiceIndex, 1);
    assert.deepEqual(resumed.answers[0], answer);
    assert.deepEqual(resumed.questions, run.questions);
  }
});

test("Legacy exams without IDs remain unmodified; duplicate option text is scored by identity", async () => {
  const { Exam } = await import("../src/models/index.js");
  const source = await publish({
    attemptLimit: 2,
    shuffleQuestions: false,
    shuffleAnswers: false,
  });
  const data = fixture({
    attemptLimit: 2,
    shuffleQuestions: false,
    shuffleAnswers: false,
  });
  const legacy = await Exam.create({
    ...data,
    teacherId: (await Exam.findById(source._id))!.teacherId,
    status: "published",
    sections: [],
    questions: [
      {
        text: "Hai lựa chọn",
        type: "single",
        options: ["Trùng", "Trùng"],
        correct: [1],
        points: 1,
      },
    ],
  });
  const before = await Exam.findById(legacy._id).lean();
  let prior: Item | undefined;
  for (const position of [0, 1]) {
    const id = await begin({ ...source, _id: legacy._id });
    const q = (await view(id)).questions[0];
    assert.ok(q.questionId);
    assert.equal(new Set(q.optionIds).size, 2);
    if (prior) assert.deepEqual(q, prior);
    prior = q;
    await students[0]
      .patch(runPath(id) + "/answers")
      .send({ answers: [[position]], flags: [], revision: 0 })
      .expect(200);
    await submit(id);
    assert.equal(
      (await students[0].get(runPath(id) + "/result").expect(200)).body.score,
      position * 10,
    );
  }
  assert.deepEqual(await Exam.findById(legacy._id).lean(), before);
});

test("Grading resolves IDs even if a legacy positional key is stale", async () => {
  const { grade, optionKey } = await import("../src/services/grading.js");
  const q = {
    questionId: "one",
    optionIds: ["b", "a", "c", "d"],
    correctIds: [optionKey("one", "a")],
    correct: [0],
    type: "single" as const,
    points: 1,
    options: ["two", "one", "three", "four"],
  };
  assert.equal(grade(q, [1]).correct, true);
  assert.equal(grade(q, [0]).correct, false);
  assert.equal(grade({ ...q, questionId: "other" }, [1]).correct, false);
  assert.equal(grade({ ...q, type: "boolean" }, [0, 3, 4, 6]).correct, true);
  assert.equal(grade({ ...q, type: "boolean" }, [1, 2, 4, 6]).correct, false);
});

test("Dependent statements remain fixed despite explicit shuffle permission", async () => {
  const data = fixture();
  data.questions[5] = { ...data.questions[5], shuffleStatements: true };
  const exam = await publish({}, data);
  for (let i = 0; i < 2; i++) {
    const id = await begin(exam);
    const original = exam.questions[5];
    const statement = (await view(id)).questions.find(
      (q: Item) => q.questionId === original.questionId,
    );
    assert.deepEqual(statement.optionIds, original.optionIds);
    await submit(id);
  }
});

for (const size of [5, 10, 20]) {
  test(
    "Concurrent save, isolation and grading for " + size + " students",
    async () => {
      const { User } = await import("../src/models/index.js");
      const password = (
        await User.findOne({ role: "student" }).select("+password").orFail()
      ).password;
      while (students.length < size) {
        const email = "load" + students.length + "@example.org";
        await User.create({
          consents: [{ ...consent, acceptedAt: new Date() }],
          email,
          role: "student",
          fullName: "Load " + students.length,
          password,
        });
        const login = await request(app)
          .post("/api/auth/login")
          .send({ email, password: "fixture-password" })
          .expect(200);
        students.push(
          request
            .agent(app)
            .set("Authorization", "Bearer " + login.body.accessToken),
        );
      }
      const exam = await publish({ attemptLimit: 0 });
      const metrics: Record<string, number[]> = {};
      async function timed<T>(label: string, work: () => Promise<T>) {
        const start = performance.now();
        const result = await work();
        (metrics[label] ??= []).push(Math.round(performance.now() - start));
        return result;
      }
      const rows = await Promise.all(
        students.slice(0, size).map(async (client, index) => {
          const id = await timed("start", () => begin(exam, client));
          const run = await timed("read", () => view(id, client));
          const items: Item[] = run.questions;
          assert.deepEqual(ids(items).sort(), ids(exam.questions).sort());
          const answers = items.map((q, k) => {
            const src = exam.questions.find(
              (v) => v.questionId === q.questionId,
            )!;
            assert.deepEqual(
              [...q.optionIds].sort(),
              [...src.optionIds].sort(),
            );
            if (q.type === "short") return "actor " + index;
            if (k >= index % 7) return [];
            const correct = q.optionIds.map((v) =>
              src.correct.includes(src.optionIds.indexOf(v)),
            );
            return q.type === "boolean"
              ? correct.map((v, j) => 2 * j + Number(v))
              : correct.flatMap((v, j) => (v ? [j] : []));
          });
          await timed(
            "save",
            async () =>
              await client
                .patch(runPath(id) + "/answers")
                .send({ answers, flags: [index % 7], revision: run.revision })
                .expect(200),
          );
          const saved = await view(id, client);
          assert.deepEqual(saved.answers, answers);
          assert.deepEqual(saved.questions, items);
          await students[(index + 1) % size].get(runPath(id)).expect(404);
          await timed("submit", () => submit(id, client));
          const result = (await client.get(runPath(id) + "/result").expect(200))
            .body;
          assert.equal(
            result.score,
            Math.round((1000 * (index % 7)) / 7) / 100,
          );
          return { id, index, score: result.score, order: items.map(rawOrder) };
        }),
      );
      assert.equal(new Set(rows.map((r) => r.id)).size, size);
      assert.equal(
        new Set(rows.map((r) => JSON.stringify(r.order))).size,
        size,
      );
      const dir = new URL("../../reports/shuffle/", import.meta.url);
      await mkdir(dir, { recursive: true });
      await writeFile(
        new URL("load-" + size + ".json", dir),
        JSON.stringify({ metrics, rows }),
      );
    },
  );
}

// Keep this last, since the in-memory limiter is shared across this test file.
test("Unlimited attempts still respect the start rate limit", async () => {
  const exam = await publish({ attemptLimit: 0 });
  const id = await begin(exam);
  for (let i = 0; i < 180; i++) {
    const response = await start(exam);
    if (response.status === 429) {
      assert.ok(response.headers["retry-after"]);
      assert.equal((await view(id)).status, "active");
      assert.notEqual(await begin(exam, students[2]), id);
      return;
    }
    assert.equal(response.status, 200);
    assert.equal(response.body._id, id);
  }
  assert.fail("No 429 response at the configured burst threshold");
});
