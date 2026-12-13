import express, { type Request } from "express";
import { randomUUID } from "node:crypto";
import { Worker } from "node:worker_threads";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { action, actor, need } from "../utils/http.js";
import { question, section } from "../validators/domain.js";
import { ImageFile, imageIds } from "../services/images.js";
import type { recognize } from "./recognize.js";
type Job = {
  owner: string;
  stage: string;
  expires: number;
  worker?: Worker;
  error?: string;
  result?: ReturnType<typeof recognize>;
  assets?: Record<string, Uint8Array>;
  saving?: boolean;
};
const jobs = new Map<string, Job>();
function drop(id: string) {
  const j = jobs.get(id);
  if (!j?.saving) {
    jobs.delete(id);
    void j?.worker?.terminate();
  }
}
setInterval(() => {
  for (const [id, j] of jobs) if (j.expires < Date.now()) drop(id);
}, 30000).unref();
function owned(req: Request) {
  const j = need(jobs.get(String(req.params.id)));
  need(j.owner === actor(req).id);
  j.expires = Date.now() + 900000;
  return j;
}
export const word = express.Router();
word.use((_req, res, next) => {
  res.set("Cache-Control", "private, no-store");
  next();
});
word.post(
  "/",
  rateLimit({
    limit: 15,
    windowMs: 60000,
    keyGenerator: (req) => actor(req).id,
  }),
  express.raw({ type: () => true, limit: "10mb", inflate: false }),
  action(async (req, res) => {
    const name = z
      .string()
      .max(255)
      .regex(/\.docx?$/i)
      .parse(req.query.name);
    const legacy = /\.doc$/i.test(name),
      mime = req.get("content-type")?.split(";")[0];
    need(
      mime === "application/octet-stream" ||
        mime ===
          (legacy
            ? "application/msword"
            : "application/vnd.openxmlformats-officedocument.wordprocessingml.document"),
      415,
      "Sai kiểu tệp Word.",
    );
    need(
      Buffer.isBuffer(req.body) &&
        req.body.subarray(0, legacy ? 8 : 4).toString("hex") ===
          (legacy ? "d0cf11e0a1b11ae1" : "504b0304"),
      400,
      "Chữ ký tệp Word không hợp lệ.",
    );
    const owner = actor(req).id,
      active = [...jobs.values()];
    need(
      active.filter((j) => j.worker).length < 3 &&
        jobs.size < 16 &&
        active.filter((j) => j.owner === owner).length < 3,
      429,
      "Hãy đóng phiên nhập trước hoặc thử lại sau.",
    );
    const id = randomUUID(),
      j: Job = {
        owner,
        stage: "Đã tải tài liệu",
        expires: Date.now() + 900000,
      };
    const dev = import.meta.url.endsWith(".ts");
    const url = new URL(dev ? "./worker.ts" : "./worker.js", import.meta.url);
    const w = new Worker(
      dev
        ? 'import("tsx/esm/api").then(m=>m.tsImport(' +
            JSON.stringify(url.href) +
            "," +
            JSON.stringify(import.meta.url) +
            "))"
        : url,
      {
        eval: dev,
        workerData: { bytes: req.body, legacy },
        resourceLimits: {
          maxOldGenerationSizeMb: 192,
          maxYoungGenerationSizeMb: 24,
        },
        execArgv: [],
      },
    );
    jobs.set(id, j);
    j.worker = w;
    const timeout = setTimeout(() => {
      j.error = "Quá thời gian xử lý.";
      void w.terminate();
    }, 35000);
    w.on("message", (m) => {
      if (m.stage) j.stage = m.stage;
      else if (m.error) j.error = m.error;
      else {
        j.result = m.result;
        j.assets = m.assets;
        j.stage = "Hoàn tất";
      }
    });
    w.on("error", () => {
      j.error = "Không khởi động được bộ đọc Word hoặc bộ nhớ không đủ.";
    });
    w.on("exit", () => {
      clearTimeout(timeout);
      j.worker = undefined;
      if (!j.result && !j.error) j.error = "Tiến trình đã dừng.";
    });
    res.status(202);
    return { id };
  }),
);
word.get(
  "/:id",
  action(async (req) => {
    const { stage, error, result } = owned(req);
    return { stage, error, result };
  }),
);
word.get(
  "/:id/images/:key",
  action(async (req, res) => {
    const data = need(
      owned(req).assets?.[z.string().uuid().parse(req.params.key)],
    );
    res.type("webp").send(Buffer.from(data));
  }),
);
word.delete(
  "/:id",
  action(async (req) => {
    need(!owned(req).saving, 409);
    drop(String(req.params.id));
    return { ok: true };
  }),
);
word.post(
  "/:id/confirm",
  action(async (req) => {
    const j = owned(req);
    need(j.result && !j.saving, 409);
    const paper = z
      .object({
        questions: z.array(question).min(1).max(200),
        sections: z.array(section).max(200),
      })
      .parse(req.body);
    need(
      !paper.sections.length ||
        paper.sections.reduce((n, s) => n + s.count, 0) ===
          paper.questions.length,
      400,
      "Sai số câu trong phần.",
    );
    const ids = [...new Set(imageIds(JSON.stringify(paper)))];
    need(
      ids.every((id) => j.assets?.[id]),
      400,
      "Ảnh không thuộc phiên nhập.",
    );
    j.saving = true;
    try {
      if (ids.length)
        await need(ImageFile.db.db, 503)
          .collection<{
            _id: string;
            owner: string;
            data: Buffer;
            createdAt: Date;
            updatedAt: Date;
          }>(ImageFile.collection.name)
          .bulkWrite(
            ids.map((id) => ({
              updateOne: {
                filter: { _id: id, owner: j.owner },
                update: {
                  $setOnInsert: {
                    createdAt: new Date(),
                    updatedAt: new Date(),
                    data: Buffer.from(j.assets![id]),
                    owner: j.owner,
                  },
                },
                upsert: true,
              },
            })),
          );
      jobs.delete(String(req.params.id));
      return paper;
    } finally {
      j.saving = false;
    }
  }),
);
