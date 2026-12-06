import { createHmac, randomBytes, randomInt } from "node:crypto";
import bcrypt from "bcryptjs";
import nodemailer from "nodemailer";
import { env } from "../config/env.js";
import { User, Session } from "../models/index.js";
import { HttpError, need } from "../utils/http.js";
import { digest } from "./auth.js";

const fields = {
  verify: "emailConfirmation",
  change: "emailReplacement",
  reset: "passwordRecovery",
} as const;
export type Purpose = keyof typeof fields;
type Account = InstanceType<typeof User>;
type Proof = { token: string } | { email: string; code: string };
const expiresIn = 30 * 60_000;
const cooldown = 60_000;
const codeDigest = (secret: string, code: string) =>
  createHmac("sha256", env.JWT_SECRET)
    .update(secret + ":" + code)
    .digest("hex");

export async function sendChallenge(
  user: Account,
  purpose: Purpose,
  email: string,
) {
  need(
    env.SMTP_URL && env.MAIL_FROM,
    503,
    "Quản trị viên cần cấu hình dịch vụ gửi email",
  );
  if (purpose === "change")
    need(!(await User.exists({ email })), 409, "Email đã được sử dụng");
  const field = fields[purpose],
    now = Date.now();
  const token = randomBytes(32).toString("base64url");
  const code = String(randomInt(1_000_000)).padStart(6, "0");
  const tokenHash = digest(token);
  const challenge = {
    email,
    tokenHash,
    codeHash: codeDigest(tokenHash, code),
    expiresAt: new Date(now + expiresIn),
    sentAt: new Date(now),
    attempts: 5,
    version: user.version,
  };
  const reserved = await User.updateOne(
    {
      _id: user._id,
      status: "active",
      version: user.version,
      email: user.email,
      ...(purpose === "verify" ? { emailVerified: false } : {}),
      [field + ".sentAt"]: { $not: { $gt: new Date(now - cooldown) } },
    },
    { $set: { [field]: challenge } },
  );
  need(
    reserved.matchedCount,
    429,
    "Vui lòng chờ ít nhất 60 giây trước khi gửi lại.",
  );
  const title =
    purpose === "reset"
      ? "Đặt lại mật khẩu"
      : purpose === "change"
        ? "Xác minh địa chỉ email mới"
        : "Xác minh tài khoản";
  const path = purpose === "reset" ? "/forgot-password" : "/verify-email";
  const link = new URL(path, env.WEB_ORIGIN);
  link.searchParams.set("purpose", purpose);
  link.hash = token;
  try {
    const smtp = new URL(env.SMTP_URL!);
    const transport = nodemailer.createTransport({
      host: smtp.hostname,
      port: Number(smtp.port || (smtp.protocol === "smtps:" ? 465 : 587)),
      secure: smtp.protocol === "smtps:",
      requireTLS: smtp.protocol !== "smtps:",
      auth: {
        user: decodeURIComponent(smtp.username),
        pass: decodeURIComponent(smtp.password),
      },
      dnsTimeout: 5000,
      connectionTimeout: 6000,
      greetingTimeout: 6000,
      socketTimeout: 10000,
    });
    await transport.sendMail({
      from: env.MAIL_FROM,
      to: email,
      subject: "FoxExam · " + title,
      text:
        title +
        " cho tài khoản FoxExam.\n\nMã xác thực: " +
        code +
        "\n\nHoặc mở liên kết này: " +
        link.href +
        "\n\nCó hiệu lực trong 30 phút và chỉ dùng một lần.",
    });
  } catch {
    await User.updateOne(
      { _id: user._id, [field + ".tokenHash"]: tokenHash },
      { $unset: { [field]: 1 } },
    );
    throw new HttpError(503, "Chưa gửi được thư. Vui lòng thử lại sau.");
  }
}

export async function consumeChallenge(
  purpose: Purpose,
  proof: Proof,
  newPassword?: string,
  actorId?: string,
) {
  const field = fields[purpose];
  const filter = {
    status: "active",
    ...(actorId ? { _id: actorId } : {}),
    [field + ".expiresAt"]: { $gt: new Date() },
    ...(purpose === "verify" ? { emailVerified: false } : {}),
    ...("token" in proof
      ? { [field + ".tokenHash"]: digest(proof.token) }
      : {
          [field + ".email"]: proof.email,
          ...(purpose === "change" ? {} : { email: proof.email }),
          [field + ".attempts"]: { $gt: 0 },
        }),
  };
  const error =
    "Mã hoặc liên kết không hợp lệ, đã hết hạn hoặc đã được sử dụng.";
  const u = need(await User.findOne(filter).select("+" + field), 400, error);
  const detail = need(u[field], 400, error);
  need(
    detail.version === u.version && detail.email && detail.tokenHash,
    400,
    error,
  );
  const same = {
    ...filter,
    _id: u._id,
    version: u.version,
    [field + ".tokenHash"]: detail.tokenHash,
  };
  if (
    "code" in proof &&
    codeDigest(detail.tokenHash!, proof.code) !== detail.codeHash
  ) {
    await User.updateOne(same, { $inc: { [field + ".attempts"]: -1 } });
    throw new HttpError(400, error);
  }
  const reset = purpose === "reset";
  const revoke = reset || purpose === "change";
  const hash = reset ? await bcrypt.hash(newPassword!, 12) : undefined;
  need(
    await User.findOneAndUpdate(
      { ...same, [field + ".expiresAt"]: { $gt: new Date() } },
      {
        $set: {
          emailVerified: true,
          ...(purpose === "change" ? { email: detail.email } : {}),
          ...(hash ? { password: hash } : {}),
        },
        $unset: revoke
          ? {
              emailConfirmation: 1,
              emailReplacement: 1,
              passwordRecovery: 1,
              pendingEmail: 1,
              verifyHash: 1,
              verifyExpires: 1,
            }
          : { [field]: 1 },
        ...(revoke ? { $inc: { version: 1 } } : {}),
      },
    ),
    400,
    error,
  );
  if (revoke)
    await Session.updateMany(
      { userId: u._id, version: u.version },
      { revokedAt: new Date() },
    );
  return { ok: true, reauthenticate: revoke };
}
