import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import { randomBytes, createHash } from "node:crypto";
import type { Request, Response } from "express";
import nodemailer from "nodemailer";
import { env } from "../config/env.js";
import { User, Session } from "../models/index.js";
import { need, HttpError } from "../utils/http.js";
export const digest = (token: string) =>
  createHash("sha256").update(token).digest("hex");
const token = () => randomBytes(32).toString("base64url");
const lifetime = 30 * 86400000;
const cookie = {
  httpOnly: true,
  secure: env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/api/auth",
};
export const publicUser = (u: InstanceType<typeof User>) => ({
  id: u._id,
  fullName: u.fullName,
  email: u.email,
  role: u.role,
  status: u.status,
  emailVerified: u.emailVerified,
  createdAt: u.createdAt,
});
function issue(
  res: Response,
  u: InstanceType<typeof User>,
  sid: string,
  refresh: string,
  expiresAt: Date,
) {
  res.cookie("fox_refresh", refresh, { ...cookie, expires: expiresAt });
  return {
    user: publicUser(u),
    accessToken: jwt.sign({ sid }, env.JWT_SECRET, {
      algorithm: "HS256",
      subject: u._id,
      issuer: "foxexam",
      expiresIn: "10m",
    }),
  };
}
export async function login(res: Response, email: string, password: string) {
  const u = await User.findOne({ email, status: "active" }).select("+password");
  if (!u || !(await bcrypt.compare(password, u.password)))
    throw new HttpError(401, "Email hoặc mật khẩu chưa đúng");
  const refresh = token(),
    expiresAt = new Date(Date.now() + lifetime);
  const s = await Session.create({
    userId: u._id,
    version: u.version,
    tokenHash: digest(refresh),
    expiresAt,
  });
  return issue(res, u, s._id, refresh, expiresAt);
}
export async function renew(req: Request, res: Response) {
  const refresh = token();
  const s = need(
    await Session.findOneAndUpdate(
      {
        tokenHash: digest(String(req.cookies.fox_refresh)),
        revokedAt: null,
        expiresAt: { $gt: new Date() },
      },
      { $set: { tokenHash: digest(refresh) } },
      { new: true },
    ),
    401,
    "Phiên đăng nhập hết hạn",
  );
  const u = need(
    await User.findOne({ _id: s.userId, status: "active", version: s.version }),
    401,
    "Phiên đăng nhập hết hạn",
  );
  return issue(res, u, s._id, refresh, s.expiresAt);
}
export async function logout(req: Request, res: Response) {
  await Session.updateOne(
    { tokenHash: digest(String(req.cookies.fox_refresh)) },
    { revokedAt: new Date() },
  );
  res.clearCookie("fox_refresh", cookie);
  return { ok: true };
}
export async function emailChange(u: InstanceType<typeof User>, email: string) {
  if (!env.SMTP_URL || !env.MAIL_FROM)
    throw new HttpError(503, "Quản trị viên cần cấu hình dịch vụ gửi email");
  if (await User.exists({ email }))
    throw new HttpError(409, "Email đã được sử dụng");
  const secret = token();
  await User.updateOne(
    { _id: u._id },
    {
      pendingEmail: email,
      verifyHash: digest(secret),
      verifyExpires: new Date(Date.now() + 1800000),
    },
  );
  await nodemailer
    .createTransport(env.SMTP_URL)
    .sendMail({
      from: env.MAIL_FROM,
      to: email,
      subject: "FoxExam · Xác minh email mới",
      text:
        "Xác nhận địa chỉ email của bạn trong 30 phút: " +
        env.WEB_ORIGIN +
        "/verify-email#" +
        secret,
    });
}
