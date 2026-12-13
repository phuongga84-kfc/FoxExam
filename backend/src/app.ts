import express, { type ErrorRequestHandler } from "express";
import helmet from "helmet";
import cors from "cors";
import cookieParser from "cookie-parser";
import { ZodError } from "zod";
import { env } from "./config/env.js";
import { api } from "./routes/index.js";
import { HttpError } from "./utils/http.js";
export const app = express();
app.disable("x-powered-by");
app.use(
  helmet(),
  cors({ origin: env.WEB_ORIGIN, credentials: true }),

  cookieParser(),
);
app.use((req, _res, next) => {
  const origin = req.get("origin");
  if (
    !["GET", "HEAD", "OPTIONS"].includes(req.method) &&
    origin &&
    origin !== env.WEB_ORIGIN
  )
    throw new HttpError(403, "Nguồn yêu cầu không hợp lệ");
  next();
});
app.get("/api/health", (_req, res) =>
  res.set("Cache-Control", "no-store").json({
    ok: true,
    capabilities: { essayQuestions: true },
  }),
);
app.use("/api/attempts/:id/answers",express.json({limit:"12mb"}));
app.use(express.json({limit:"1mb"}));
app.use("/api", api);
app.use((_req, _res, next) =>
  next(new HttpError(404, "Đường dẫn không tồn tại")),
);
const errors: ErrorRequestHandler = (e, _req, res, next) => {
  if (res.headersSent) {
    next(e);
    return;
  }
  const status =
    e instanceof ZodError ? 400 : e.code === 11000 ? 409 : (e.status ?? 500);
  res.status(status).json({
    message:
      e instanceof ZodError
        ? "Dữ liệu chưa hợp lệ: " +
          e.issues.map((i) => i.path.join(".") + " " + i.message).join(", ")
        : e.code === 11000
          ? "Dữ liệu đã tồn tại"
          : status >= 500
            ? "Dịch vụ tạm thời không khả dụng"
            : e.message,
  });
};
app.use(errors);
