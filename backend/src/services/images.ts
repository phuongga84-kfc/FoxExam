import express from "express";
import sharp from "sharp";
import { Schema, model } from "mongoose";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { id } from "../validators/domain.js";
import { actor, action, need, HttpError } from "../utils/http.js";
import { Attempt } from "../models/index.js";
import { owned } from "./attempts.js";
const assetSchema = new Schema(
  {
    _id: { type: String, default: randomUUID },
    owner: { type: String, required: true, index: true },
    personalCard: Boolean,
    attemptId: String,
    index: Number,
    data: { type: Buffer, required: true, select: false },
  },
  { timestamps: true },
);
export const ImageFile = model("ExamImage", assetSchema);
export const marker = (key: string) => "[[ảnh:" + key + "]]";
export const imageIds = (s: string) =>
  Array.from(s.matchAll(/\[\[ảnh:([a-f0-9-]{36})\]\]/g), (m) => m[1]);
const bytes = z.coerce
  .number()
  .int()
  .min(1024)
  .max(12 * 1024 * 1024)
  .default(5 * 1024 * 1024)
  .parse(process.env.IMAGE_MAX_BYTES);
export const readImageBody = express.raw({
  type: ["image/png", "image/jpeg", "image/webp"],
  limit: bytes,
});
export const upload = action(async (req) => {
  const user = actor(req);
  let attemptId: string | undefined, index: number | undefined;
  const personalCard=user.role==="student"&&req.query.personalCard==="1"
  if (user.role === "student"&&!personalCard) {
    attemptId = id.parse(req.query.attemptId);
    index = z.coerce.number().int().nonnegative().parse(req.query.index);
    const run = await owned(req, attemptId);
    need(
      run.status === "active" && run.questions[index]?.essay?.allowImage,
      403,
      "Câu này chưa bật đính kèm ảnh",
    );
  }
  need(
    Buffer.isBuffer(req.body) && req.body.length,
    400,
    "Chọn ảnh PNG, JPEG hoặc WebP",
  );
  let data: Buffer;
  try {
    const pipeline = sharp(req.body, {
      limitInputPixels: 16000000,
      failOn: "warning",
    });
    const meta = await pipeline.metadata();
    if (
      req.get("content-type")?.split(";")[0] !== "image/" + meta.format ||
      !["png", "jpeg", "webp"].includes(meta.format ?? "") ||
      (meta.pages ?? 1) > 1
    )
      throw Error();
    data = await pipeline
      .rotate()
      .resize({
        width: 2400,
        height: 2400,
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality: 85 })
      .toBuffer();
  } catch {
    throw new HttpError(
      400,
      "Ảnh không hợp lệ hoặc vượt giới hạn 16 megapixel",
    );
  }
  need(data.length <= bytes, 413, "Ảnh vượt dung lượng cho phép");
  const file = await ImageFile.create({
    data,
    owner: user.id,
    personalCard,
    attemptId,
    index,
  });
  return { id: file._id };
});
export const download = action(async (req, res) => {
  const key = id.parse(req.params.id),
    file = need(await ImageFile.findById(key));
  if (file.owner !== req.actor?.id) {
    need(!file.personalCard,403);
    const run = await owned(req, id.parse(req.query.attemptId), true);
    const teacher =
      req.actor?.role === "teacher" && req.actor.id === run.teacherId;
    if (file.attemptId) {
      need(
        file.attemptId === run._id &&
          teacher &&
          String(run.answers[file.index!]).includes(marker(key)),
        403,
      );
    } else {
      need(
        run.teacherId === file.owner &&
          (teacher ||
            run.status === "active" ||
            run.settings.allowReview ||
            (run.settings.mode === "practice" && run.settings.retryWrong)) &&
          (run.sections?.some((s) => s.material?.includes(marker(key))) ||
            run.questions.some((q, index) =>
              [
                q.text,
                ...q.options,
                ...(teacher ||
                (run.status === "submitted" &&
                  run.settings.allowReview &&
                  run.settings.showExplanation) ||
                (run.settings.mode === "practice" && run.settings.showExplanation &&
                  ((run.status === "active" && run.settings.showCorrect) ||
                    run.checked.includes(index) ||
                    (run.status === "submitted" && run.settings.retryWrong)))
                  ? [q.explanation]
                  : []),
              ].some((s) => s?.includes(marker(key))),
            )),
        403,
      );
    }
  }
  const blob = need(await ImageFile.findById(key).select("+data"));
  res.set("Cache-Control", "private, no-store").type("webp").send(blob.data);
});
export async function validateImages(
  run: InstanceType<typeof Attempt>,
  answers: (string | number[])[],
) {
  for (const [index, answer] of answers.entries()) {
    if (
      run.questions[index].type !== "essay" ||
      typeof answer !== "string" ||
      !answer.includes("[[ảnh:")
    )
      continue;
    const keys = [...new Set(imageIds(answer))];
    need(
      run.questions[index].essay?.allowImage &&
        keys.length <= 4 &&
        keys.length > 0,
      400,
      "Đính kèm tối đa bốn ảnh cho câu được phép",
    );
    need(
      (await ImageFile.countDocuments({
        _id: { $in: keys },
        owner: run.userId,
        attemptId: run._id,
        index,
      })) === keys.length,
      400,
      "Ảnh không thuộc câu trả lời",
    );
  }
}
export async function gradingImages(
  run: InstanceType<typeof Attempt>,
  index: number,
) {
  const question = run.questions[index],
    answer = String(run.answers[index]);
  let offset = 0;
  const section = run.sections.find((s) => {
    offset += s.count;
    return index < offset;
  });
  const files = ImageFile.find({
    $or: [
      {
        _id: { $in: imageIds(question.text + (section?.material ?? "")) },
        owner: run.teacherId,
        attemptId: null,
      },
      {
        _id: { $in: imageIds(answer) },
        attemptId: run._id,
        index,
        owner: run.userId,
      },
    ],
  })
    .select("+data")
    .cursor({ batchSize: 1 });
  const images = [];
  let size = 0;
  for await (const file of files) {
    size += file.data.length;
    need(
      size <= 12 * 1024 * 1024,
      413,
      "Tổng dung lượng ảnh của câu vượt giới hạn chấm AI",
    );
    images.push({
      label:
        (file.attemptId ? "Ảnh bài làm " : "Ảnh đề bài ") + marker(file._id),
      inlineData: {
        data: file.data.toString("base64"),
        mimeType: "image/webp",
      },
    });
  }
  return images;
}
