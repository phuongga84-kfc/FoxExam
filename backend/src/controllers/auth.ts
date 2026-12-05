import { z } from "zod";
import bcrypt from "bcryptjs";
import { User, Session } from "../models/index.js";
import { action, actor, need } from "../utils/http.js";
import {
  email,
  password,
  fullName,
  registration,
} from "../validators/domain.js";
import * as auth from "../services/auth.js";
export const register = action(async (req, res) => {
  const v = registration.parse(req.body);
  const u = await User.create({
    fullName: v.fullName,
    email: v.email,
    role: v.role,
    password: await bcrypt.hash(v.password, 12),
  });
  res.status(201);
  return auth.publicUser(u);
});
export const login = action(async (req, res) => {
  const v = z.object({ email, password: z.string().max(256) }).parse(req.body);
  return auth.login(res, v.email, v.password);
});
export const refresh = action(auth.renew),
  logout = action(auth.logout);
export const me = action(async (req) =>
  auth.publicUser(need(await User.findById(actor(req).id))),
);
export const profile = action(async (req) => {
  const v = z
    .object({ email: email.optional(), fullName: fullName.optional() })
    .strict()
    .parse(req.body);
  const u = need(await User.findById(actor(req).id));
  if (v.email && v.email !== u.email) await auth.emailChange(u, v.email);
  if (v.fullName) {
    u.fullName = v.fullName;
    await u.save();
  }
  return auth.publicUser(u);
});
export const verify = action(async (req) => {
  const { token } = z.object({ token: z.string().length(43) }).parse(req.body);
  const filter = {
    verifyHash: auth.digest(token),
    verifyExpires: { $gt: new Date() },
  };
  const u = need(
    await User.findOne(filter),
    400,
    "Liên kết xác minh đã hết hạn",
  );
  need(
    await User.findOneAndUpdate(
      { ...filter, _id: u._id },
      {
        $set: { email: u.pendingEmail, emailVerified: true },
        $unset: { pendingEmail: 1, verifyHash: 1, verifyExpires: 1 },
        $inc: { version: 1 },
      },
    ),
    400,
    "Liên kết không hợp lệ",
  );
  return { ok: true };
});
export const changePassword = action(async (req) => {
  const v = z
    .object({ currentPassword: z.string().max(256), password })
    .strict()
    .parse(req.body);
  const u = need(await User.findById(actor(req).id).select("+password"));
  need(
    await bcrypt.compare(v.currentPassword, u.password),
    403,
    "Mật khẩu hiện tại chưa đúng",
  );
  need(
    await User.findOneAndUpdate(
      { _id: u._id, version: u.version },
      {
        $set: { password: await bcrypt.hash(v.password, 12) },
        $inc: { version: 1 },
      },
    ),
    409,
    "Tài khoản đã thay đổi",
  );
  await Session.updateMany(
    { userId: u._id, version: u.version },
    { revokedAt: new Date() },
  );
  return { ok: true };
});
