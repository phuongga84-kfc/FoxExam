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
import { sendChallenge, consumeChallenge } from "../services/email-actions.js";
export const register = action(async (req, res) => {
  const v = registration.parse(req.body);
  const u = await User.create({
    consents:[{...v.consent,acceptedAt:new Date()}],
    fullName: v.fullName,
    email: v.email,
    role: v.role,
    password: await bcrypt.hash(v.password, 12),
  });
  res.status(201);
  let verificationSent = true;
  try {
    await sendChallenge(u, "verify", u.email);
  } catch {
    verificationSent = false;
  }
  return { ...auth.publicUser(u), verificationSent };
});
export const login = action(async (req, res) => {
  const v = z.object({ email, password: z.string().max(256) }).parse(req.body);
  return auth.login(res, v.email, v.password);
});
export const refresh = action(auth.renew),
  logout = action(auth.logout);
export const me = action(async (req) =>
  auth.publicUser(need(await User.findById(actor(req).id).select("+consents"))),
);
export const profile = action(async (req) => {
  const v = z
    .object({ email: email.optional(), fullName: fullName.optional() })
    .strict()
    .parse(req.body);
  const u = need(await User.findById(actor(req).id).select("+consents"));
  need(u.emailVerified, 403, "Hãy xác minh email trước khi sửa hồ sơ.");
  const changing = v.email && v.email !== u.email;
  if (changing) await sendChallenge(u, "change", v.email!);
  if (v.fullName) {
    need(
      (
        await User.updateOne(
          { _id: u._id, version: u.version, emailVerified: true },
          { $set: { fullName: v.fullName } },
        )
      ).matchedCount,
      409,
      "Tài khoản đã thay đổi",
    );
    u.fullName = v.fullName;
  }
  return auth.publicUser(u);
});
const linkToken = z.string().regex(/^[A-Za-z0-9_-]{43}$/u);
const code = z.string().regex(/^\d{6}$/u);
const proof = z.union([
  z.object({ token: linkToken }).strict(),
  z.object({ email, code }).strict(),
]);
export const resend = action(async (req) => {
  const u = need(await User.findById(actor(req).id));
  if (!u.emailVerified) await sendChallenge(u, "verify", u.email);
  return { ok: true };
});
export const confirmChange = action(async (req) =>
  consumeChallenge(
    "change",
    z.object({ email, code }).strict().parse(req.body),
    undefined,
    actor(req).id,
  ),
);
export const forgot = action(async (req) => {
  const v = z.object({ email }).strict().parse(req.body);
  const u = await User.findOne({ email: v.email, status: "active" });
  // Keep the response uniform for existing accounts, unknown addresses and rate-limited requests.
  if (u) void sendChallenge(u, "reset", u.email).catch(() => {});
  return { ok: true };
});
export const recover = action(async (req) => {
  const { password: next, ...v } = z
    .union([
      z.object({ token: linkToken, password }).strict(),
      z.object({ email, code, password }).strict(),
    ])
    .parse(req.body);
  return consumeChallenge("reset", v, next);
});
export const verify = action(async (req) => {
  const purpose = z
    .enum(["verify", "change"])
    .optional()
    .parse(req.body?.purpose);
  const { purpose: _purpose, ...body } = req.body ?? {};
  const v = proof.parse(body);
  if (purpose === "verify" || !("token" in v)) {
    need(
      purpose !== "change",
      400,
      "Hãy nhập mã email mới trong trang Tài khoản.",
    );
    return consumeChallenge("verify", v);
  }
  if (purpose === "change") return consumeChallenge("change", v);
  const { token } = v;
  const filter = {
    status: "active",
    pendingEmail: { $type: "string" },
    "emailReplacement.tokenHash": { $exists: false },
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
      { ...filter, _id: u._id, version: u.version },
      {
        $set: { email: u.pendingEmail, emailVerified: true },
        $unset: { pendingEmail: 1, verifyHash: 1, verifyExpires: 1 },
        $inc: { version: 1 },
      },
    ),
    400,
    "Liên kết không hợp lệ",
  );
  return { ok: true, reauthenticate: true };
});
export const changePassword = action(async (req) => {
  const v = z
    .object({ currentPassword: z.string().max(256), password })
    .strict()
    .parse(req.body);
  const u = need(await User.findById(actor(req).id).select("+password"));
  need(u.emailVerified, 403, "Hãy xác minh email trước khi đổi mật khẩu.");
  need(
    await bcrypt.compare(v.currentPassword, u.password),
    403,
    "Mật khẩu hiện tại chưa đúng",
  );
  need(
    await User.findOneAndUpdate(
      { _id: u._id, version: u.version, emailVerified: true },
      {
        $unset: {
          passwordRecovery: 1,
          emailReplacement: 1,
          pendingEmail: 1,
          verifyHash: 1,
          verifyExpires: 1,
        },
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
