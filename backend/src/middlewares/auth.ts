import { requiresConsent } from "../legalVersions.js";
import type { RequestHandler } from "express";
import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { User, Session } from "../models/index.js";
import { need } from "../utils/http.js";
export const identify: RequestHandler = async (req, _res, next) => {
  const header = req.get("authorization");
  if (!header) {
    next();
    return;
  }
  let claims;
  try {
    claims = jwt.verify(header.replace(/^Bearer /, ""), env.JWT_SECRET, {
      algorithms: ["HS256"],
      issuer: "foxexam",
    });
  } catch {
    need(false, 401, "Token đã hết hạn");
    return;
  }
  if (
    typeof claims === "string" ||
    typeof claims.sub !== "string" ||
    typeof claims.sid !== "string"
  ) {
    need(false, 401, "Token không hợp lệ");
    return;
  }
  const s = need(
    await Session.findOne({
      _id: claims.sid,
      userId: claims.sub,
      revokedAt: null,
      expiresAt: { $gt: new Date() },
    }),
    401,
    "Phiên đăng nhập đã kết thúc",
  );
  const u = need(
    await User.findOne({
      _id: s.userId,
      version: s.version,
      status: "active",
    }).select("+consents"),
    401,
    "Tài khoản không khả dụng",
  );
  req.actor = {
    consentRequired: requiresConsent(u.consents),
    id: u._id,
    role: u.role,
    name: u.fullName,
    sid: s._id,
  };
  next();
};
export const authorize =
  (role?: string): RequestHandler =>
  (req, _res, next) => {
    need(req.actor, 401, "Vui lòng đăng nhập");
    need(
      !role || req.actor?.role === role,
      403,
      "Bạn không có quyền thực hiện",
    );
    next();
  };
