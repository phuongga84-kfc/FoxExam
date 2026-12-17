import type { RequestHandler } from "express";
import { User, Attempt } from "../models/index.js";
import { action, actor, need } from "../utils/http.js";
import { consent } from "../validators/domain.js";

export const history = action(
  async (req) =>
    need(await User.findById(actor(req).id).select("+consents")).consents ?? [],
);
export const accept = action(async (req) => {
  const entry = consent.parse(req.body?.consent);
  await User.updateOne(
    {
      _id: actor(req).id,
      status: "active",
      consents: { $not: { $elemMatch: entry } },
    },
    { $push: { consents: { ...entry, acceptedAt: new Date() } } },
  );
  return { consentRequired: false };
});
export const ongoing = action(async (req) =>
  Attempt.find({
    userId: actor(req).id,
    status: "active",
    deadline: { $gt: new Date() },
  })
    .select("_id title deadline")
    .lean(),
);
export const enforce: RequestHandler = async (req, _res, next) => {
  if (!req.actor?.consentRequired) return next();
  // start checks consent after checking for a resumable attempt.
  if (req.method === "POST" && /^\/exams\/[^/]+\/start$/.test(req.path))
    return next();
  const attempt = req.path.match(
    /^\/attempts\/([^/]+)(?:\/(answers|practice|submit))?$/,
  );
  const image =
    /^\/images(?:\/[^/]+)?$/.test(req.path) && !req.query.personalCard;
  const id = attempt?.[1] ?? (image ? req.query.attemptId : null);
  need(
    typeof id === "string" &&
      (await Attempt.exists({
        _id: id,
        userId: req.actor.id,
        status: "active",
      })),
    428,
    "Vui lòng xác nhận điều khoản và chính sách bảo mật",
  );
  next();
};
