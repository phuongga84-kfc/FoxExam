import { consent } from "./consent.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import request from "supertest";
test("guest feedback, first answer, review and unlimited sessions", async () => {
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
      maxScore: 10,
      passScore: 5,
      settings: {
        allowGuest: true,
        mode: "practice",
        shuffleQuestions: true,
        shuffleAnswers: true,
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
        await guest
          .post(path)
          .send({ consent, guestName: "Khách thử" })
          .expect(200)
      ).body._id,
      run = "/api/attempts/" + id;
    assert.equal(
      (
        await guest
          .post(path)
          .send({ consent, guestName: "Khách thử" })
          .expect(200)
      ).body._id,
      id,
    );
    await request(app).get(run).expect(404);
    const options = (await guest.get(run).expect(200)).body.questions[0]
      .options as string[];
    const act = (action: string, answer?: number[]) =>
      guest
        .post(run + "/practice")
        .send({ index: 0, action, answer })
        .expect(200);
    const right = ["a", "b"].map((o) => options.indexOf(o));
    assert.equal(
      (await act("check", [options.indexOf("c")])).body.correct,
      false,
    );
    assert.equal((await guest.get(run)).body.feedback.correct, false);
    assert.equal((await act("check", right)).body.correct, true);
    await act("next");
    const result = (await guest.get(run + "/result").expect(200)).body;
    assert.equal(result.score, 0);
    assert.deepEqual(result.reviewIndices, [0]);
    await act("check", right);
    await act("next");
    assert.equal((await Attempt.findById(id))?.score, 0);
    assert.notEqual(
      (
        await guest
          .post(path)
          .send({ consent, guestName: "Khách thử" })
          .expect(200)
      ).body._id,
      id,
    );
  } finally {
    await mongoose.disconnect();
    await db.stop();
  }
});
