import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Head, State, Pager, Empty, date } from "../components/ui";
import { api, task, useData, session, reset } from "../services/api";
import type { Page, Row } from "../types";
export function Results() {
  const teacher = session((s) => s.user?.role === "teacher"),
    [page, setPage] = useState(1),
    [filters, set] = useState(() => location.search.slice(1)),
    q = useData<Page<Row>>("/results?limit=20&page=" + page + "&" + filters);
  return (
    <>
      <Head title="Kết quả thi">
        {teacher && (
          <button
            onClick={() =>
              task(async () => {
                const r = await api.get("/results/export?" + filters, {
                    responseType: "blob",
                  }),
                  url = URL.createObjectURL(r.data),
                  a = document.createElement("a");
                a.href = url;
                a.download = "FoxExam.xlsx";
                a.click();
                setTimeout(() => URL.revokeObjectURL(url), 1000);
              }, "Đã xuất bảng điểm")
            }
          >
            Xuất Excel
          </button>
        )}
      </Head>
      {teacher && (
        <form
          className="panel inlineform"
          onSubmit={(e) => {
            e.preventDefault();
            const p = new URLSearchParams();
            for (const [k, v] of new FormData(e.currentTarget))
              if (v) p.set(k, String(v).trim());
            set(p.toString());
            setPage(1);
          }}
        >
          <label>
            Học sinh
            <input name="search" placeholder="Tìm theo họ tên" />
          </label>
          <FilterSelect label="Lớp" name="classId" path="/classes" />
          <FilterSelect label="Đề thi" name="examId" path="/exams" />
          <button>Lọc</button>
        </form>
      )}
      <State loading={q.isLoading} error={q.error} />
      {q.data && (
        <section className="panel">
          {q.data.items.map((r) => (
            <div className="line" key={r._id}>
              <div>
                <strong>{r.title}</strong>
                <small>
                  {r.name} · {date(r.startedAt)} · {date(r.submittedAt)}
                </small>
              </div>
              <div>
                {r.score !== undefined ? r.score + " / " + r.maxScore : "—"} ·{" "}
                {r.status === "submitted" ? (
                  <Link to={"/result/" + r._id}>Xem bài</Link>
                ) : teacher ? (
                  "Đang thi"
                ) : (
                  <Link to={"/attempt/" + r._id}>Tiếp tục</Link>
                )}
              </div>
            </div>
          ))}
          {!q.data.total && <Empty>Chưa có lượt thi phù hợp.</Empty>}
          <Pager page={page} set={setPage} total={q.data.total} />
        </section>
      )}
    </>
  );
}
function FilterSelect({
  label,
  name,
  path,
}: {
  label: string;
  name: string;
  path: string;
}) {
  const [page, set] = useState(1),
    q = useData<Page<Row>>(path + "?limit=20&page=" + page);
  return (
    <div>
      <label>
        {label}
        <select name={name}>
          <option value="">Tất cả</option>
          {q.data?.items.map((r) => (
            <option key={r._id} value={r._id}>
              {r.title || r.name}
            </option>
          ))}
        </select>
      </label>
      {q.data && q.data.total > 20 && (
        <button
          type="button"
          onClick={() => set(page * 20 >= q.data.total ? 1 : page + 1)}
        >
          Trang lựa chọn {page}
        </button>
      )}
    </div>
  );
}
export function Account() {
  const u = session((s) => s.user)!,
    nav = useNavigate();
  return (
    <>
      <Head title="Cài đặt tài khoản" />
      <section className="panel">
        <p>
          {u.role === "teacher" ? "Giáo viên" : "Học sinh"} · Hoạt động · Ngày
          tạo {date(u.createdAt)}
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const v = Object.fromEntries(new FormData(e.currentTarget));
            void task(
              async () => {
                const r = await api.patch("/users/profile", v);
                session.setState({ user: r.data });
              },
              v.email !== u.email
                ? "Kiểm tra email mới để xác minh"
                : "Đã cập nhật hồ sơ",
            );
          }}
        >
          <label>
            Họ tên
            <input name="fullName" defaultValue={u.fullName} required />
          </label>
          <label>
            Email
            <input name="email" type="email" defaultValue={u.email} required />
          </label>
          <button>Lưu hồ sơ</button>
        </form>
      </section>
      <form
        className="panel"
        onSubmit={(e) => {
          e.preventDefault();
          const v = Object.fromEntries(new FormData(e.currentTarget));
          void task(async () => {
            await api.patch("/users/change-password", v);
            reset();
            nav("/login");
          }, "Đã đổi mật khẩu. Vui lòng đăng nhập lại.");
        }}
      >
        <h2>Đổi mật khẩu</h2>
        <label>
          Mật khẩu hiện tại
          <input name="currentPassword" type="password" required />
        </label>
        <label>
          Mật khẩu mới
          <input name="password" type="password" minLength={10} required />
        </label>
        <button>Đổi mật khẩu và kết thúc các phiên</button>
      </form>
    </>
  );
}
export function Verify() {
  const nav = useNavigate();
  return (
    <main className="standalone">
      <section className="panel">
        <h1>Xác minh email mới</h1>
        <button
          className="primary"
          onClick={() =>
            task(async () => {
              await api.post("/users/verify-email", {
                token: location.hash.slice(1),
              });
              reset();
              nav("/login", { replace: true });
            }, "Đã xác minh email mới")
          }
        >
          Xác nhận thay đổi
        </button>
      </section>
    </main>
  );
}
