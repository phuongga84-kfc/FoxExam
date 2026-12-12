import { randomUUID } from "node:crypto";
import { Schema, model } from "mongoose";
import { z } from "zod";
import { actor, action, need } from "../utils/http.js";
import { id } from "../validators/domain.js";
import { ownExam } from "../services/catalog.js";

const Draft = model(
  "AuthorDraft",
  new Schema({
    _id: String,
    revision: { type: String, required: true },
    snapshot: { type: String, required: true },
    touched: { type: Date, expires: "30d", required: true },
  }),
);
const conflict =
  "Bản nháp đã thay đổi ở cửa sổ khác. Tải lại để xem phiên bản mới.";
async function key(req: import("express").Request) {
  const owner = actor(req),
    exam = z.union([id, z.literal("new")]).parse(req.params.exam);
  if (exam !== "new") await ownExam(exam, owner);
  return owner.id + ":" + exam;
}
export const read = action(async (req) => {
  const doc = await Draft.findById(await key(req));
  return doc
    ? { revision: doc.revision, snapshot: doc.snapshot, touched: doc.touched }
    : { revision: null };
});
export const save = action(async (req) => {
  const _id = await key(req);
  const { revision, snapshot } = z
    .object({
      revision: id.nullable(),
      snapshot: z.string().min(2).max(900000),
    })
    .parse(req.body);
  const next = { revision: randomUUID(), snapshot, touched: new Date() };
  if (revision) {
    need(
      await Draft.findOneAndUpdate({ _id, revision }, { $set: next }),
      409,
      conflict,
    );
  } else {
    try {
      await Draft.create({ _id, ...next });
    } catch (error) {
      if ((error as { code?: number }).code === 11000)
        need(false, 409, conflict);
      throw error;
    }
  }
  return { revision: next.revision };
});
export const clear = action(async (req) => {
  const result = await Draft.deleteOne({
    _id: await key(req),
    revision: id.parse(req.query.revision),
  });
  need(result.deletedCount, 409, conflict);
  return { ok: true };
});
