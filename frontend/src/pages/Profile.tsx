import {PrivacyPanel} from "../legal/Consent";
import { Themes, ActivityPreference } from "../components/Workspace";
import { useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  BadgeCheck,
  KeyRound,
  Mail,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import { Logo, date } from "../components/ui";
import { api, message, reset, session, toast } from "../services/api";
import "../profile.css";

function values(event: FormEvent<HTMLFormElement>) {
  return Object.fromEntries(new FormData(event.currentTarget)) as Record<
    string,
    string
  >;
}
function CodeInput() {
  return (
    <label>
      Mã xác thực 6 chữ số
      <input
        className="profile-code"
        name="code"
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9]{6}"
        placeholder="000000"
        maxLength={6}
        required
      />
    </label>
  );
}
function useSubmission() {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await fn();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, run };
}
export function Account() {
  const u = session((s) => s.user)!;
  const nav = useNavigate();
  const [shown, reveal] = useState(false),
    [strength, rate] = useState("");
  const [pending, setPending] = useState("");
  const [changeForm, showChange] = useState(false);
  const profile = useSubmission(),
    password = useSubmission(),
    confirmation = useSubmission(),
    replacement = useSubmission();
  function signInAgain(text: string) {
    reset();
    toast(text);
    nav("/login", { replace: true });
  }

  return (
    <div className="profile-page">
      <header className="profile-hero">
        <div className="profile-avatar" aria-hidden>
          {u.fullName
            .trim()
            .split(/\s+/)
            .slice(-2)
            .map((part) => part[0])
            .join("")
            .toLocaleUpperCase("vi")}
        </div>
        <div>
          <small>HỒ SƠ CÁ NHÂN</small>
          <h1>{u.fullName}</h1>
          <p>
            {u.role === "teacher" ? "Giáo viên" : "Học sinh"} · Tham gia{" "}
            {date(u.createdAt)}
          </p>
        </div>
        <span className="profile-badge" data-verified={u.emailVerified}>
          {u.emailVerified ? <BadgeCheck size={16} /> : <Mail size={16} />}
          {u.emailVerified ? "Đã xác minh email" : "Chưa xác minh email"}
        </span>
      </header>
      {!u.emailVerified && (
        <section className="panel profile-verification">
          <div className="profile-icon">
            <Mail size={22} />
          </div>
          <div>
            <h2>Xác minh email</h2>
            <p>
              Mở liên kết gửi tới <strong>{u.email}</strong> hoặc nhập mã trong
              thư để mở khóa chỉnh sửa hồ sơ và đổi mật khẩu.
            </p>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                const { code } = values(event);
                void confirmation.run(async () => {
                  await api.post("/users/verify-email", {
                    email: u.email,
                    code,
                    purpose: "verify",
                  });
                  const { data } = await api.get("/auth/me");
                  session.setState({ user: data });
                  toast("Đã xác minh email");
                });
              }}
            >
              <CodeInput />
              {confirmation.error && <p role="alert">{confirmation.error}</p>}
              <div className="actions">
                <button className="primary" disabled={confirmation.busy}>
                  Xác minh
                </button>
                <button
                  type="button"
                  disabled={confirmation.busy}
                  onClick={() =>
                    confirmation.run(async () => {
                      await api.post("/users/resend-verification");
                      toast("Đã gửi thư. Mã mới thay thế mã trước đó.");
                    })
                  }
                >
                  Gửi lại email
                </button>
              </div>
            </form>
          </div>
        </section>
      )}
      <section className="panel preferences">
        <div>
          <h2>Giao diện</h2>
          <small>Lưu trên thiết bị này</small>
        </div>
        <Themes />
      </section>
      <ActivityPreference />
      <PrivacyPanel/>
      <div className="profile-grid">
        <section className="panel profile-card">
          <div className="profile-card-title">
            <div className="profile-icon">
              <UserRound size={21} />
            </div>
            <div>
              <h2>Thông tin cá nhân</h2>
              <p>Cập nhật tên hiển thị và địa chỉ email.</p>
            </div>
          </div>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              const data = values(event);
              void profile.run(async () => {
                const { data: updated } = await api.patch(
                  "/users/profile",
                  data,
                );
                session.setState({ user: updated });
                if (data.email.trim().toLowerCase() !== u.email) {
                  setPending(data.email.trim());
                  showChange(true);
                  toast("Đã gửi mã và liên kết tới email mới");
                } else toast("Đã cập nhật hồ sơ");
              });
            }}
          >
            <label>
              Họ tên
              <input
                name="fullName"
                autoComplete="name"
                defaultValue={u.fullName}
                maxLength={100}
                required
                disabled={!u.emailVerified}
              />
            </label>
            <label>
              Email
              <input
                name="email"
                type="email"
                autoComplete="email"
                defaultValue={u.email}
                required
                disabled={!u.emailVerified}
              />
            </label>
            {profile.error && <p role="alert">{profile.error}</p>}
            <button
              className="primary"
              disabled={profile.busy || !u.emailVerified}
            >
              {profile.busy ? "Đang lưu…" : "Lưu hồ sơ"}
            </button>
          </form>
          {u.emailVerified && (
            <div className="profile-change">
              {!changeForm ? (
                <button onClick={() => showChange(true)}>
                  Nhập mã đổi email
                </button>
              ) : (
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    const data = values(event);
                    void replacement.run(async () => {
                      await api.post("/users/confirm-email-change", data);
                      signInAgain("Đã đổi email. Đăng nhập bằng địa chỉ mới.");
                    });
                  }}
                >
                  <p>
                    Địa chỉ hiện tại chỉ thay đổi sau khi email mới được xác
                    minh.
                  </p>
                  <label>
                    Email mới
                    <input
                      name="email"
                      type="email"
                      defaultValue={pending}
                      required
                    />
                  </label>
                  <CodeInput />
                  {replacement.error && <p role="alert">{replacement.error}</p>}
                  <button disabled={replacement.busy}>
                    Xác nhận email mới
                  </button>
                </form>
              )}
            </div>
          )}
        </section>
        <section className="panel profile-card">
          <div className="profile-card-title">
            <div className="profile-icon">
              <ShieldCheck size={22} />
            </div>
            <div>
              <h2>Bảo mật tài khoản</h2>
              <p>Đổi mật khẩu sẽ kết thúc các phiên đăng nhập.</p>
            </div>
          </div>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              const data = values(event);
              void password.run(async () => {
                await api.patch("/users/change-password", data);
                signInAgain("Đã đổi mật khẩu. Vui lòng đăng nhập lại.");
              });
            }}
          >
            <label>
              Mật khẩu hiện tại
              <input
                type={shown ? "text" : "password"}
                name="currentPassword"
                autoComplete="current-password"
                required
                disabled={!u.emailVerified}
              />
            </label>
            <label>
              Mật khẩu mới
              <input
                type={shown ? "text" : "password"}
                name="password"
                onChange={(e) =>
                  rate(
                    e.target.value.length < 10
                      ? "Chưa đủ 10 ký tự"
                      : e.target.value.length >= 14 &&
                          /\d/.test(e.target.value) &&
                          /[^a-z0-9]/i.test(e.target.value)
                        ? "Mạnh"
                        : "Trung bình",
                  )
                }
                autoComplete="new-password"
                minLength={10}
                required
                disabled={!u.emailVerified}
              />
            </label>
            <label className="reveal">
              <input
                type="checkbox"
                checked={shown}
                onChange={(e) => reveal(e.target.checked)}
              />
              Hiện mật khẩu
            </label>
            {strength && (
              <p aria-live="polite">Độ mạnh ước tính · {strength}</p>
            )}
            {password.error && <p role="alert">{password.error}</p>}
            <button
              className="primary"
              disabled={password.busy || !u.emailVerified}
            >
              {password.busy ? "Đang cập nhật…" : "Đổi mật khẩu"}
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}

export function Verify() {
  const nav = useNavigate(),
    [params] = useSearchParams();
  const [token] = useState(() => location.hash.slice(1));
  const current = session((s) => s.user);
  const { busy, error, run } = useSubmission();
  return (
    <main className="standalone">
      <Logo />
      <section className="panel profile-card">
        <div className="profile-icon">
          <BadgeCheck size={24} />
        </div>
        <h1>Xác minh email</h1>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            const { email, code } = values(event);
            const purpose =
              params.get("purpose") === "change"
                ? "change"
                : params.get("purpose") === "verify" || !token
                  ? "verify"
                  : undefined;
            void run(async () => {
              const { data } = await api.post(
                "/users/verify-email",
                token ? { token, purpose } : { email, code, purpose },
              );
              if (current && !data.reauthenticate) {
                const { data: user } = await api.get("/auth/me");
                session.setState({ user });
                nav("/app/account", { replace: true });
              } else {
                if (data.reauthenticate) reset();
                nav("/login", { replace: true });
              }
              toast("Đã xác minh email");
            });
          }}
        >
          {!token && (
            <>
              <label>
                Email
                <input
                  name="email"
                  type="email"
                  autoComplete="email"
                  defaultValue={current?.email}
                  required
                />
              </label>
              <CodeInput />
            </>
          )}
          {error && <p role="alert">{error}</p>}
          <button className="primary" disabled={busy}>
            Xác minh email
          </button>
        </form>
        <Link to={current ? "/app/account" : "/login"}>Quay lại</Link>
      </section>
    </main>
  );
}

export function ForgotPassword() {
  const nav = useNavigate();
  const [token] = useState(() => location.hash.slice(1));
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const request = useSubmission(),
    recovery = useSubmission();
  async function send(address: string) {
    await api.post("/auth/forgot-password", { email: address });
    setEmail(address);
    setSent(true);
  }
  return (
    <main className="standalone">
      <Logo />
      <section className="panel profile-card">
        <div className="profile-icon">
          <KeyRound size={23} />
        </div>
        <h1>{token || sent ? "Đặt lại mật khẩu" : "Quên mật khẩu"}</h1>
        {!token && !sent && (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              const { email } = values(event);
              void request.run(() => send(email));
            }}
          >
            <p>
              Nhập địa chỉ gắn với tài khoản để nhận mã hoặc liên kết đặt lại.
            </p>
            <label>
              Email
              <input
                name="email"
                type="email"
                autoComplete="email"
                defaultValue={email}
                required
              />
            </label>
            <button className="primary" disabled={request.busy}>
              Gửi yêu cầu
            </button>
          </form>
        )}
        {(token || sent) && (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              const { code, password, confirm } = values(event);
              void recovery.run(async () => {
                if (password !== confirm)
                  throw Error("Hai mật khẩu chưa khớp.");
                await api.post(
                  "/auth/reset-password",
                  token ? { token, password } : { email, code, password },
                );
                reset();
                toast("Đã đặt lại mật khẩu. Bạn có thể đăng nhập ngay.");
                nav("/login", { replace: true });
              });
            }}
          >
            {!token && (
              <>
                <p role="status">
                  Nếu địa chỉ <strong>{email}</strong> có tài khoản, bạn sẽ nhận
                  được email.
                </p>
                <CodeInput />
              </>
            )}
            <label>
              Mật khẩu mới
              <input
                type="password"
                name="password"
                minLength={10}
                autoComplete="new-password"
                required
              />
            </label>
            <label>
              Nhập lại mật khẩu
              <input
                type="password"
                name="confirm"
                minLength={10}
                autoComplete="new-password"
                required
              />
            </label>
            {recovery.error && <p role="alert">{recovery.error}</p>}
            <button className="primary" disabled={recovery.busy}>
              Đặt lại mật khẩu
            </button>
            {sent && (
              <div className="actions">
                <button
                  type="button"
                  disabled={request.busy}
                  onClick={() => request.run(() => send(email))}
                >
                  Gửi lại mã
                </button>
                <button type="button" onClick={() => setSent(false)}>
                  Đổi địa chỉ
                </button>
              </div>
            )}
          </form>
        )}
        {request.error && <p role="alert">{request.error}</p>}
        <Link className="profile-back" to="/login">
          <ArrowLeft size={16} /> Quay lại đăng nhập
        </Link>
      </section>
    </main>
  );
}
