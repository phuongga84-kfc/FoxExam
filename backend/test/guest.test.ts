import { consent } from "./consent.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import request from "supertest";
test("guest session, backend timeout, result visibility and attempt limit", async () => {
  const db = await MongoMemoryServer.create();
  try {
    Object.assign(process.env, {
      MONGODB_URI: db.getUri(),
      JWT_SECRET: randomBytes(40).toString("hex"),
      WEB_ORIGIN: "http://localhost:5173",
    });
    const { app } = await import("../src/app.js"),
      { Exam, Attempt } = await import("../src/models/index.js");
    await mongoose.connect(db.getUri());
    await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
    const e = await Exam.create({
      teacherId: "owner",
      title: "Guest test",
      examType: "public",
      status: "published",
      duration: 1,
      maxScore: 10,
      passScore: 5,
      settings: {
        allowGuest: true,
        attemptLimit: 1,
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
    const guest = request.agent(app),
      path = "/api/exams/" + e._id + "/start";
    const id = (
        await guest.post(path).send({ consent, guestName: "Khách thử" }).expect(200)
      ).body._id,
      run = "/api/attempts/" + id;
    assert.equal(
      (await guest.post(path).send({ consent, guestName: "Khách thử" }).expect(200)).body
        ._id,
      id,
    );
    await request(app).get(run).expect(404);
    const options = (await guest.get(run).expect(200)).body.questions[0]
      .options as string[];
    await guest
      .patch(run + "/answers")
      .send({
        answers: [["a", "b"].map((o) => options.indexOf(o))],
        flags: [],
        revision: 0,
      })
      .expect(200);
    await Attempt.updateOne(
      { _id: id },
      { deadline: new Date(Date.now() - 1000) },
    );
    await guest
      .patch(run + "/answers")
      .send({ answers: [[]], flags: [], revision: 1 })
      .expect(409);
    const result = (await guest.get(run + "/result").expect(200)).body;
    assert.equal(result.score, undefined);
    assert.equal(result.questions, undefined);
    const saved = await Attempt.findById(id);
    assert.equal(saved?.score, 10);
    assert.equal(+saved!.submittedAt!, +saved!.deadline);
    await guest.post(run + "/submit").expect(200);
    await guest.post(path).send({ consent, guestName: "Khách thử" }).expect(409);
  } finally {
    await mongoose.disconnect();
    await db.stop();
  }
});
