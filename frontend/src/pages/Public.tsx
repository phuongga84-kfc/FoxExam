import { LegalLinks, useConsent } from "../legal/Consent";
import { AttemptLimit } from "../components/AttemptLimit";
import { useState } from "react";
import {
  Link,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  BookOpen,
  ClipboardCheck,
  ChartNoAxesCombined,
  KeyRound,
} from "lucide-react";
import { Logo, State, date } from "../components/ui";
import { api, session, message, toast, useData, task } from "../services/api";
import type { Exam } from "../types";
export function Landing() {
  const user = session((s) => s.user);
  return (
    <div className="landing">
      <nav>
        <Logo />
        <div className="actions">
          <Link to="/login">Đăng nhập</Link>
          <Link className="primary" to={user ? "/app" : "/register"}>
            {user ? "Vào dashboard" : "Tạo tài khoản"}
          </Link>
        </div>
      </nav>
      <main>
        <section className="hero">
          <div>
            <small>FoxLabs / GIÁO DỤC</small>
            <h1>
              Không gian thi
              <br />
              <em>trực tuyến.</em>
            </h1>
            <p>
              Tạo đề, tổ chức kỳ thi và theo dõi tiến bộ của học sinh trong cùng
              một không gian.
            </p>
            <Link className="primary" to="/register">
              Bắt đầu với FoxExam
            </Link>
          </div>
          <div className="joinpanel">
            <div className="paper" aria-hidden="true">
              <ClipboardCheck size={45} />
              <i />
              <i />
              <i />
            </div>
            <small>PHÒNG THI</small>
            <h2>Tham gia bài thi</h2>
            <JoinCode />
          </div>
        </section>
        <section className="features">
          {[
            [BookOpen, "Lớp học", "Quản lý thành viên và giao bài theo lớp."],
            [
              ClipboardCheck,
              "Đề thi",
              "Soạn câu hỏi, đặt lịch và cấu hình lượt thi.",
            ],
            [
              ChartNoAxesCombined,
              "Kết quả",
              "Theo dõi điểm số và xem lại bài làm.",
            ],
          ].map(([Icon, t, d]) => {
            const I = Icon as typeof BookOpen;
            return (
              <article key={String(t)}>
                <I />
                <h3>{String(t)}</h3>
                <p>{String(d)}</p>
              </article>
            );
          })}
        </section>
      </main>
      <footer>
        FoxExam <span>Thuộc hệ sinh thái FoxLabs</span>
        <LegalLinks />
      </footer>
    </div>
  );
}
function JoinCode() {
  const [code, set] = useState("");
  const nav = useNavigate();
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        nav("/join/" + code.trim().toUpperCase());
      }}
    >
      <label>
        Mã đề thi
        <input
          required
          maxLength={10}
          minLength={10}
          placeholder="Nhập mã gồm 10 ký tự"
          value={code}
          onChange={(e) => set(e.target.value)}
        />
      </label>
      <button className="primary">
        <KeyRound size={17} /> Vào phòng thi
      </button>
    </form>
  );
}
export function Join() {
  const legal = useConsent();
  const { code } = useParams();
  const [saved, remember] = useState(
      () => localStorage.getItem("fox-guest-name") || "",
    ),
    [guestName, setName] = useState(saved),
    [editing, edit] = useState(!saved),
    [starting, start] = useState(false);
  const q = useData<Exam>(
    "/exams/code/" + encodeURIComponent(code || ""),
    !!code,
  );
  const nav = useNavigate(),
    u = session((s) => s.user);
  return (
    <main className="standalone">
      <Logo />
      <section className="panel">
        <h1>Tham gia đề thi</h1>
        {!code ? (
          <JoinCode />
        ) : (
          <>
            <State loading={q.isLoading} error={q.error} />
            {q.data && (
              <>
                <h2>{q.data.title}</h2>
                {q.data.instructions && <p>{q.data.instructions}</p>}
                <p>
                  {q.data.questionCount} câu · {q.data.duration} phút
                </p>
                <AttemptLimit exam={q.data} />
                {q.data.state !== "ongoing" && (
                  <p className="join-availability" role="status">
                    {q.data.state === "ended"
                      ? "Đề thi đã đóng" +
                        (q.data.endAt ? " lúc " + date(q.data.endAt) : "") +
                        "."
                      : "Đề thi chưa mở" +
                        (q.data.startAt
                          ? ". Thời gian mở đề: " + date(q.data.startAt)
                          : "") +
                        "."}
                  </p>
                )}
                {q.data.state === "ongoing" &&
                  !u &&
                  q.data.settings.allowGuest &&
                  (editing ? (
                    <label>
                      Tên hiển thị
                      <input
                        maxLength={100}
                        value={guestName}
                        onChange={(ev) => setName(ev.target.value)}
                      />
                    </label>
                  ) : (
                    <p>
                      Tham gia với tên <strong>{saved}</strong>{" "}
                      <button onClick={() => edit(true)}>Đổi tên</button>
                    </p>
                  ))}
                {!u &&
                  q.data.state === "ongoing" &&
                  q.data.settings.allowGuest &&
                  q.data.canStart &&
                  !q.data.canResume &&
                  legal.controls}
                {q.data.state !== "ongoing" ? null : !u &&
                  !q.data.settings.allowGuest ? (
                  <Link className="primary" to={"/login?code=" + code}>
                    Đăng nhập để thi
                  </Link>
                ) : (
                  <button
                    className="primary"
                    disabled={
                      starting ||
                      q.data.canStart === false ||
                      (!u &&
                        (guestName.trim().length < 2 ||
                          (!q.data.canResume && !legal.valid)))
                    }
                    onClick={async () => {
                      start(true);
                      try {
                        const started = await task(async () => {
                          const r = await api.post(
                            "/exams/" + q.data._id + "/start",
                            u
                              ? {}
                              : {
                                  guestName: guestName.trim(),
                                  consent: legal.consent,
                                },
                          );
                          if (!u) {
                            remember(guestName.trim());
                            localStorage.setItem(
                              "fox-guest-name",
                              guestName.trim(),
                            );
                          }
                          nav("/attempt/" + r.data._id);
                        }, "");
                        if (!started && q.data.canResume) await q.refetch();
                      } finally {
                        start(false);
                      }
                    }}
                  >
                    {q.data.canStart === false
                      ? "Đã hết lượt làm bài"
                      : "Bắt đầu làm bài"}
                  </button>
                )}
              </>
            )}
          </>
        )}
      </section>
    </main>
  );
}
const base = z.object({
  email: z.string().email("Email chưa đúng định dạng"),
  password: z.string().min(1, "Nhập mật khẩu"),
  fullName: z.string().optional(),
  confirmPassword: z.string().optional(),
  role: z.enum(["teacher", "student"]).optional(),
});
export function Auth({ registering = false }: { registering?: boolean }) {
  const nav = useNavigate(),
    [params] = useSearchParams(),
    [error, set] = useState("");
  const legal = useConsent();
  const schema = base.superRefine((v, c) => {
    if (
      registering &&
      (!v.fullName?.trim() ||
        v.password.length < 10 ||
        v.password !== v.confirmPassword)
    )
      c.addIssue({
        code: "custom",
        path: ["confirmPassword"],
        message: "Nhập họ tên, mật khẩu ít nhất 10 ký tự và xác nhận khớp.",
      });
  });
  const f = useForm<z.infer<typeof base>>({
    resolver: zodResolver(schema),
    defaultValues: { role: "student" },
  });
  return (
    <main className="standalone">
      <Logo />
      <form
        className="panel"
        onSubmit={f.handleSubmit(async (v) => {
          try {
            if (registering) {
              const { data } = await api.post("/auth/register", {
                ...v,
                consent: legal.consent,
              });
              toast(
                data.verificationSent
                  ? "Đã tạo tài khoản. Kiểm tra email để xác minh."
                  : "Đã tạo tài khoản. Bạn có thể gửi lại thư xác minh trong Tài khoản.",
              );
            }
            const { data } = await api.post("/auth/login", {
              email: v.email,
              password: v.password,
            });
            session.setState({ ...data, ready: true });
            nav(
              params.get("code")
                ? "/join/" + encodeURIComponent(params.get("code")!)
                : "/app",
              { replace: true },
            );
          } catch (e) {
            set(message(e));
          }
        })}
      >
        <small>TÀI KHOẢN FOXEXAM</small>
        <h1>{registering ? "Tạo tài khoản" : "Đăng nhập"}</h1>
        {registering && (
          <label>
            Họ và tên
            <input autoComplete="name" {...f.register("fullName")} />
          </label>
        )}
        <label>
          Email
          <input type="email" autoComplete="email" {...f.register("email")} />
        </label>
        <label>
          Mật khẩu
          <input
            type="password"
            autoComplete={registering ? "new-password" : "current-password"}
            {...f.register("password")}
          />
        </label>
        {registering && (
          <>
            <label>
              Nhập lại mật khẩu
              <input type="password" {...f.register("confirmPassword")} />
            </label>
            <label>
              Loại tài khoản
              <select {...f.register("role")}>
                <option value="student">Học sinh</option>
                <option value="teacher">Giáo viên</option>
              </select>
            </label>
          </>
        )}
        {registering ? legal.controls : <LegalLinks />}
        {Object.values(f.formState.errors).map((e) => (
          <p role="alert" key={e.message}>
            {e.message}
          </p>
        ))}
        {error && <p role="alert">{error}</p>}
        {!registering && (
          <Link className="forgot-link" to="/forgot-password">
            Quên mật khẩu?
          </Link>
        )}
        <button className="primary" disabled={f.formState.isSubmitting}>
          {registering ? "Đăng ký" : "Đăng nhập"}
        </button>
        <Link to={(registering ? "/login" : "/register") + location.search}>
          {registering
            ? "Đã có tài khoản? Đăng nhập"
            : "Chưa có tài khoản? Đăng ký"}
        </Link>
      </form>
    </main>
  );
}
