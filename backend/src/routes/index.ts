import * as legal from "../middlewares/legal.js";
import smart from "./smart.js";
import { word } from "../word/routes.js";
import * as drafts from "../controllers/drafts.js";
import * as learning from "../controllers/learning.js";
import * as images from "../services/images.js";
import * as lib from "../controllers/library.js";
import { Router } from "express";
import { rateLimit, ipKeyGenerator } from "express-rate-limit";
import * as auth from "../controllers/auth.js";
import * as c from "../controllers/catalog.js";
import * as s from "../controllers/statistics.js";
import * as attempts from "../services/attempts.js";
import { authorize, identify } from "../middlewares/auth.js";
import { action } from "../utils/http.js";
import { email, id } from "../validators/domain.js";
export const api = Router();
const authWindow = {
  windowMs: 900000,
  standardHeaders: "draft-7" as const,
  legacyHeaders: false,
  message: { message: "Quá nhiều yêu cầu. Vui lòng thử lại sau." },
};
// Independent action budgets. Bound total traffic even when emails vary on a shared IP.
const limit = [
  rateLimit({
    ...authWindow,
    limit: 160,
    keyGenerator: (req) =>
      req.route.path + ":" + ipKeyGenerator(req.ip ?? "unknown"),
  }),
  rateLimit({
    ...authWindow,
    limit: 40,
    keyGenerator: (req) => {
      const account = email.safeParse(req.body?.email);
      return [
        req.route.path,
        ipKeyGenerator(req.ip ?? "unknown"),
        account.success ? account.data : "",
      ].join(":");
    },
  }),
];
api.post("/auth/register", limit, auth.register);
api.post("/auth/login", limit, auth.login);
api.post("/auth/refresh", auth.refresh);
api.post("/auth/logout", auth.logout);
api.post("/users/verify-email", limit, auth.verify);
api.post("/auth/forgot-password", limit, auth.forgot);
api.post("/auth/reset-password", limit, auth.recover);
api.use(identify);
const user = authorize(),
  teacher = authorize("teacher"),
  student = authorize("student");
api.get("/auth/me", user, auth.me);
api.get("/legal/history", user, legal.history);
api.get("/legal/ongoing", user, legal.ongoing);
api.post("/legal/accept", user, legal.accept);
api.use(legal.enforce);
api.use("/smart", student, smart);
api.use("/word-imports", teacher, word);
api.get("/attempts/history", student, learning.history);
api.get("/statistics/student/topics", student, learning.insights);
api.get("/bookmarks", student, learning.bookmarks);
api.post("/bookmarks/:id", student, learning.bookmark);
api
  .route("/bookmarks/:id/:index")
  .patch(student, learning.editBookmark)
  .delete(student, learning.editBookmark);
api.post(
  "/images",
  user,
  rateLimit({
    windowMs: 60000,
    limit: 30,
    keyGenerator: (req) => req.actor!.id,
    message: { message: "Đã đạt giới hạn tải ảnh. Vui lòng thử lại sau." },
  }),
  images.readImageBody,
  images.upload,
);
api.get("/images/:id", images.download);
api
  .route("/author-drafts/:exam")
  .get(teacher, drafts.read)
  .put(teacher, drafts.save)
  .delete(teacher, drafts.clear);

api.get("/users/profile", user, auth.me);
api.post("/users/resend-verification", limit, user, auth.resend);
api.post("/users/confirm-email-change", limit, user, auth.confirmChange);
api.patch("/users/profile", user, auth.profile);
api.patch("/users/change-password", user, auth.changePassword);
api.route("/classes").get(user, c.classes).post(teacher, c.createClass);
api.post("/classes/join", student, c.join);
api
  .route("/classes/:id")
  .get(user, c.classDetail)
  .patch(teacher, c.editClass)
  .delete(teacher, c.archiveClass);
api.post("/classes/:id/rotate-code", teacher, c.rotateCode);
api.post("/classes/:id/leave", student, c.leave);
api.get("/classes/:id/members", teacher, c.members);
api.delete("/classes/:id/members/:userId", teacher, c.removeMember);
api.get("/library", teacher, lib.library);
api.route("/folders").get(teacher, lib.folders).post(teacher, lib.addFolder);
api
  .route("/folders/:id")
  .patch(teacher, lib.renameFolder)
  .delete(teacher, lib.deleteFolder);
api.post("/library/move", teacher, lib.move);
api.get("/exams/:id/leaderboard", lib.leaderboard);
api.route("/exams").get(user, c.exams).post(teacher, c.createExam);
api.get("/exams/code/:code", c.byCode);
api
  .route("/exams/:id")
  .get(c.detail)
  .patch(teacher, c.editExam)
  .delete(teacher, c.examStatus("trashed"));
api.post("/exams/:id/restore", teacher, c.examStatus("draft"));
api.post("/exams/:id/copy", teacher, c.copyExam);
api.post("/exams/:id/unpublish", teacher, c.examStatus("draft", "published"));
api.post("/exams/:id/archive", teacher, c.examStatus("archived"));
api.post("/exams/:id/publish", teacher, c.examStatus("published"));
api.post(
  "/exams/:id/start",
  rateLimit({
    windowMs: 60000,
    limit: 180,
    keyGenerator: (req) => req.actor?.id ?? ipKeyGenerator(req.ip ?? "unknown"),
    standardHeaders: "draft-7",
    legacyHeaders: false,
    message: { message: "Quá nhiều yêu cầu bắt đầu. Vui lòng thử lại sau." },
  }),
  action((req, res) => attempts.start(req, res, id.parse(req.params.id))),
);
api.get(
  "/attempts/:id",
  action(async (req) =>
    attempts.view(await attempts.owned(req, id.parse(req.params.id))),
  ),
);
api.post(
  "/attempts/:id/practice",
  action((req) => attempts.practice(req, id.parse(req.params.id))),
);
api.get(
  "/attempts/:id/result",
  action(async (req) =>
    attempts.result(
      await attempts.owned(req, id.parse(req.params.id), true),
      req.actor?.role === "teacher",
    ),
  ),
);
api.get("/statistics/teacher", teacher, s.overview);
api.get("/statistics/student", student, s.overview);
api.get("/statistics/classes/:id", teacher, s.classStats);
api.get("/statistics/exams/:id", teacher, s.examStats);
api.get("/results", user, s.results);
api.get("/results/export", teacher, s.excel);
