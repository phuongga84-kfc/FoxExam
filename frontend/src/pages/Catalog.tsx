import { AttemptLimit } from "../components/AttemptLimit";
import { Metrics } from "../components/Metrics";
import { Insights } from "../components/Insights";
import {
  BookOpen,
  LockKeyhole,
  School,
  Files,
  ChartColumn,
  ClipboardCheck,
  Target,
  ArrowUpRight,
  Settings2,
  Copy,
  CalendarDays,
} from "lucide-react";
import { Dialog, normalize, Status, useDelayed } from "../components/Workspace";
import { Plus, Users, GraduationCap, LayoutGrid, List } from "lucide-react";
import { ExamLibrary } from "../components/ExamLibrary";
import { ExamReports } from "../components/ExamReports";
import { useState } from "react";
import { Link, useParams, useNavigate, useSearchParams } from "react-router-dom";
import "./student-exams.css";
import {
  Head,
  State,
  Confirm,
  Pager,
  labels,
  date,
  Empty,
} from "../components/ui";
import { session, useData, api, task, toast } from "../services/api";
import { Rows } from "./Dashboard";
import type { Exam, Row, Page, Stats } from "../types";
export function Classes() {
  const [open, toggle] = useState(location.search === "?create=1"),
    [search, find] = useState(""),
    [status, filter] = useState(""),
    [grid, layout] = useState(true);
  const term = normalize(useDelayed(search));
  const teacher = session((s) => s.user?.role === "teacher"),
    [page, setPage] = useState(1),
    q = useData<Page<Row>>("/classes?page=" + page + "&limit=20");
  const classes = q.data?.items;
  const largest =
    classes
      ?.slice()
      .sort((a, b) => (b.memberCount ?? 0) - (a.memberCount ?? 0))
      .slice(0, 5) ?? [];
  const maxSize = largest[0]?.memberCount ?? 0;
  const rows =
    classes?.filter(
      (r) =>
        (!status || status === r.status) &&
        normalize(r.name || "").includes(term),
    ) || [];
  return (
    <>
      <header className="welcome">
        <div>
          <small>
            <CalendarDays size={15} />
            {new Date().toLocaleDateString("vi-VN", {
              weekday: "long",
              day: "numeric",
              month: "long",
              year: "numeric",
            })}
          </small>
          <h1>{teacher ? "Quản lý lớp học" : "Lớp học của tôi"}</h1>
          <p>
            {teacher
              ? "Theo dõi sĩ số, quản lý thành viên và xem kết quả từng lớp."
              : "Tham gia lớp và mở các đề thi được giao."}
          </p>
        </div>
        {teacher && (
          <button className="primary" onClick={() => toggle(true)}>
            <Plus size={18} />
            Tạo lớp học
          </button>
        )}
      </header>
      <h2>Tổng quan lớp học</h2>
      {(q.data?.total ?? 0) > 20 && (
        <p>
          Trạng thái, sĩ số và bộ lọc áp dụng cho các lớp trên trang {page}.
        </p>
      )}
      <Metrics
        className="class-counts"
        metrics={[
          ["Tổng số lớp", q.data?.total ?? "—", School],
          [
            "Đang hoạt động",
            classes?.filter((c) => c.status === "active").length ?? "—",
            BookOpen,
          ],
          [
            "Đã khóa",
            classes?.filter((c) => c.status === "locked").length ?? "—",
            LockKeyhole,
          ],
          [
            "Lượt ghi danh",
            classes?.reduce((sum, c) => sum + (c.memberCount ?? 0), 0) ?? "—",
            Users,
          ],
        ]}
      />
      {(!teacher || open) && (
        <ClassForm teacher={teacher} close={() => toggle(false)} />
      )}
      {teacher && largest.length > 1 && maxSize > 0 && (
        <section className="panel sizes">
          <div className="section-title">
            <h2>Sĩ số theo lớp</h2>
            <small>
              Tối đa 5 lớp đông nhất
              {(q.data?.total ?? 0) > 20 ? " trên trang này" : ""}
            </small>
          </div>
          {largest.map((c) => (
            <Link
              key={c._id}
              to={"/app/classes/" + c._id}
              aria-label={
                "Sĩ số lớp " + c.name + " · " + c.memberCount + " học sinh"
              }
            >
              <span>{c.name}</span>
              <div>
                <i
                  style={{
                    width: ((c.memberCount ?? 0) / maxSize) * 100 + "%",
                  }}
                />
              </div>
              <b>{c.memberCount}</b>
            </Link>
          ))}
        </section>
      )}
      <section className="panel filters class-tools">
        <h2>Danh sách lớp</h2>
        <input
          type="search"
          aria-label="Tìm lớp"
          placeholder="Tìm tên lớp…"
          value={search}
          onChange={(e) => find(e.target.value)}
        />
        <select
          aria-label="Trạng thái lớp"
          value={status}
          onChange={(e) => filter(e.target.value)}
        >
          <option value="">Mọi trạng thái</option>
          {["active", "locked", "archived"].map((k) => (
            <option key={k} value={k}>
              {labels[k]}
            </option>
          ))}
        </select>
        <div className="segments">
          <button
            aria-label="Dạng lưới"
            aria-pressed={grid}
            onClick={() => layout(true)}
          >
            <LayoutGrid size={18} />
          </button>
          <button
            aria-label="Danh sách"
            aria-pressed={!grid}
            onClick={() => layout(false)}
          >
            <List size={18} />
          </button>
        </div>
      </section>
      <State loading={q.isLoading} error={q.error} retry={q.refetch} />
      {q.data && (
        <>
          <div className={grid ? "class-grid" : "class-list"}>
            {rows.map((r) => (
              <Link
                aria-label={r.name}
                key={r._id}
                to={"/app/classes/" + r._id}
                className="panel class-link"
              >
                <div className="tile-icon">
                  <GraduationCap />
                </div>
                <div>
                  <h2>{r.name}</h2>
                  <p>{r.description || r.teacherName}</p>
                </div>
                <small>
                  <Users size={16} />
                  {r.memberCount} học sinh <ArrowUpRight size={17} />
                </small>
                <Status value={r.status}>{labels[r.status!]}</Status>
              </Link>
            ))}
          </div>
          {!rows.length && (
            <section className="panel class-empty">
              <Empty>
                {q.data.total
                  ? "Không có lớp phù hợp trên trang này."
                  : "Chưa có lớp học."}
                {teacher && !q.data.total && (
                  <button onClick={() => toggle(true)}>Tạo lớp đầu tiên</button>
                )}
              </Empty>
            </section>
          )}
          <Pager page={page} set={setPage} total={q.data.total} />
        </>
      )}
    </>
  );
}
function ClassForm({
  teacher,
  close,
}: {
  teacher: boolean;
  close: () => void;
}) {
  const [busy, wait] = useState(false);
  const form = (
    <form
      className={teacher ? "" : "panel inlineform"}
      onSubmit={(e) => {
        e.preventDefault();
        const f = e.currentTarget,
          v = new FormData(f);
        wait(true);
        void task(
          async () => {
            await api
              .post(
                teacher ? "/classes" : "/classes/join",
                teacher
                  ? { name: v.get("name"), description: v.get("description") }
                  : { code: v.get("code") },
              )
              .finally(() => wait(false));
            f.reset();
            close();
          },
          teacher ? "Đã tạo lớp" : "Đã tham gia lớp",
        );
      }}
    >
      {teacher ? (
        <>
          <label>
            Tên lớp
            <input name="name" required maxLength={150} />
          </label>
          <label>
            Mô tả
            <input name="description" maxLength={2000} />
          </label>
        </>
      ) : (
        <label>
          Mã tham gia
          <input name="code" required minLength={10} maxLength={10} />
        </label>
      )}
      <button disabled={busy} className="primary">
        {teacher ? "Tạo lớp" : "Tham gia"}
      </button>
    </form>
  );
  return teacher ? (
    <Dialog title="Tạo lớp học" close={close}>
      {form}
    </Dialog>
  ) : (
    form
  );
}
export function ClassDetail() {
  const [editing, edit] = useState(false),
    [saving, save] = useState(false);
  const { id } = useParams(),
    nav = useNavigate(),
    path = "/classes/" + id,
    teacher = session((s) => s.user?.role === "teacher"),
    [page, setPage] = useState(1),
    [ep, setEp] = useState(1),
    q = useData<Row>(path),
    members = useData<Page<Row>>(
      path + "/members?page=" + page + "&limit=20",
      teacher,
    ),
    exams = useData<Page<Row>>(
      "/exams?classId=" + id + "&page=" + ep + "&limit=20",
    ),
    stats = useData<Stats>("/statistics/classes/" + id, teacher),
    v = q.data;
  if (!v) return <State loading={q.isLoading} error={q.error} />;
  return (
    <>
      <header className="welcome room-heading">
        <div>
          <small>
            <GraduationCap size={18} />
            {v.teacherName}
            <Status value={v.status}>{labels[v.status!]}</Status>
          </small>
          <h1>{v.name}</h1>
          {v.description && <p>{v.description}</p>}
        </div>
        {teacher && (
          <div className="actions">
            <button onClick={() => edit(true)}>
              <Settings2 size={17} />
              Chỉnh sửa lớp
            </button>
            <Link className="primary" to={"/app/results?classId=" + id}>
              <ChartColumn size={17} />
              Xem kết quả
            </Link>
          </div>
        )}
      </header>
      <Metrics
        className={teacher ? "" : "student-counts"}
        metrics={
          teacher
            ? [
                ["Học sinh", v.memberCount ?? "—", Users],
                ["Đề thi", exams.data?.total ?? "—", Files],
                ["Lượt làm bài", stats.data?.count ?? "—", ClipboardCheck],
                ["Bài đã nộp", stats.data?.completed ?? "—", BookOpen],
                [
                  "Điểm trung bình",
                  stats.data?.average?.toFixed(2) ?? "—",
                  ChartColumn,
                ],
                [
                  "Tỷ lệ hoàn thành",
                  stats.data ? stats.data.completion + "%" : "—",
                  Target,
                ],
              ]
            : [
                ["Học sinh", v.memberCount ?? "—", Users],
                ["Đề thi", exams.data?.total ?? "—", Files],
              ]
        }
      />
      <section className="panel room-tools">
        {teacher ? (
          <>
            <div className="actions">
              <strong>Mã tham gia</strong>
              <code>{v.joinCode}</code>
              <button
                aria-label="Sao chép mã lớp"
                title="Sao chép mã lớp"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(v.joinCode!);
                    toast("Đã sao chép mã lớp");
                  } catch {
                    toast(
                      "Không thể sao chép tự động. Hãy chọn mã lớp để sao chép.",
                      true,
                    );
                  }
                }}
              >
                <Copy size={16} />
              </button>
            </div>
            <div className="actions">
              <Confirm
                label="Đổi mã lớp"
                onConfirm={() =>
                  task(() => api.post(path + "/rotate-code"), "Đã tạo mã mới")
                }
              />
              <Confirm
                danger
                label="Lưu trữ lớp"
                onConfirm={() => task(() => api.delete(path), "Đã lưu trữ")}
              />
            </div>
            {editing && (
              <Dialog title="Chỉnh sửa lớp" close={() => edit(false)}>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const data = Object.fromEntries(
                      new FormData(e.currentTarget),
                    );
                    save(true);
                    try {
                      if (
                        await task(
                          () => api.patch(path, data),
                          "Đã cập nhật lớp",
                        )
                      )
                        edit(false);
                    } finally {
                      save(false);
                    }
                  }}
                >
                  <label>
                    Tên lớp
                    <input name="name" defaultValue={v.name} required />
                  </label>
                  <label>
                    Mô tả
                    <textarea name="description" defaultValue={v.description} />
                  </label>
                  <label>
                    Trạng thái
                    <select name="status" defaultValue={v.status}>
                      {["active", "locked", "archived"].map((s) => (
                        <option value={s} key={s}>
                          {labels[s]}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button className="primary" disabled={saving}>
                    {saving ? "Đang lưu…" : "Lưu thay đổi"}
                  </button>
                </form>
              </Dialog>
            )}
          </>
        ) : (
          <Confirm
            danger
            label="Rời lớp"
            onConfirm={() =>
              task(async () => {
                await api.post(path + "/leave");
                nav("/app/classes");
              }, "Đã rời lớp")
            }
          />
        )}
      </section>
      {teacher && (
        <>
          <State
            loading={stats.isLoading}
            error={stats.error}
            retry={stats.refetch}
          />
          {stats.data && (
            <div className="bento insights room-insights">
              <Insights data={stats.data} />
            </div>
          )}
        </>
      )}
      <div className={teacher ? "bento room-lists" : ""}>
        {teacher && (
          <section className="panel">
            <h2>Thành viên</h2>
            <State loading={members.isLoading} error={members.error} />
            {members.data?.items.map((m) => (
              <div className="line" key={m._id}>
                <div>
                  <Link
                    to={"/app/results?studentId=" + m._id + "&classId=" + id}
                  >
                    {m.fullName}
                  </Link>
                  <small>{m.email}</small>
                </div>
                <Confirm
                  danger
                  label="Xóa khỏi lớp"
                  onConfirm={() =>
                    task(
                      () => api.delete(path + "/members/" + m._id),
                      "Đã xóa thành viên",
                    )
                  }
                />
              </div>
            ))}
            {members.data && !members.data.total && (
              <Empty>Lớp chưa có học sinh.</Empty>
            )}
            <Pager page={page} set={setPage} total={members.data?.total || 0} />
          </section>
        )}
        <section className="panel">
          <h2>Đề thi của lớp</h2>
          <State loading={exams.isLoading} error={exams.error} />
          {exams.data && (
            <>
              <Rows
                rows={exams.data.items}
                to={(r) => "/app/exams/" + r._id}
                empty="Chưa có đề thi."
              />
              <Pager page={ep} set={setEp} total={exams.data.total} />
            </>
          )}
        </section>
      </div>
    </>
  );
}
export function Exams() {
  const teacher = session((s) => s.user?.role === "teacher");
  return teacher ? <ExamLibrary /> : <StudentExams />;
}
const examDates = new Intl.DateTimeFormat("vi-VN", {
  timeZone: "Asia/Ho_Chi_Minh",
});
const subjectOptions = {
  math: "Toán",
  literature: "Ngữ văn",
  english: "Tiếng Anh",
  history: "Lịch sử",
  geography: "Địa lý",
  physics: "Vật lý",
  chemistry: "Hóa học",
  biology: "Sinh học",
  computing: "Tin học",
  civics: "GDCD / Kinh tế và pháp luật",
  technology: "Công nghệ",
  science: "Khoa học tự nhiên",
  other: "Khác / chưa ghi môn",
};
function StudentExams() {
  const [params, setParams] = useSearchParams();
  const value = (name: string) => params.get(name) ?? "";
  const page = Number(value("page")) || 1;
  const search = useDelayed(value("search").trim());
  const invalid =
    !!value("from") && !!value("to") && value("from") > value("to");
  const filters = [
    "grade",
    "subject",
    "from",
    "to",
    "dateBy",
    "mode",
    "state",
    "access",
  ];
  const query = new URLSearchParams({ page: String(page), limit: "20" });
  for (const name of filters) if (value(name)) query.set(name, value(name));
  if (search) query.set("search", search);
  const pending = search !== value("search").trim();
  const q = useData<Page<Exam>>("/exams?" + query, !invalid && !pending);
  function change(name: string, next: string) {
    const copy = new URLSearchParams(params);
    copy.delete("page");
    if (next) copy.set(name, next);
    else copy.delete(name);
    setParams(copy, { replace: true });
  }
  function select(
    name: string,
    label: string,
    all: string,
    options: Record<string, string>,
  ) {
    return (
      <label>
        {label}
        <select
          value={value(name)}
          onChange={(e) => change(name, e.target.value)}
        >
          <option value="">{all}</option>
          {Object.entries(options).map(([key, title]) => (
            <option key={key} value={key}>
              {title}
            </option>
          ))}
        </select>
      </label>
    );
  }
  const filtered =
    !!value("search") ||
    filters.some((name) => name !== "dateBy" && value(name));
  return (
    <>
      <Head title="Danh sách bài thi" />
      <section className="panel student-filters" aria-label="Bộ lọc đề thi">
        <div className="student-search">
          <input
            type="search"
            aria-label="Tìm đề thi"
            placeholder="Tìm tên đề, mã đề hoặc môn học"
            maxLength={100}
            value={value("search")}
            onChange={(e) => change("search", e.target.value)}
          />
          <button
            disabled={!filtered && !value("dateBy")}
            onClick={() => setParams({}, { replace: true })}
          >
            Xóa bộ lọc
          </button>
        </div>
        <div className="student-fields">
          {select("grade", "Khối lớp", "Tất cả khối", {
            ...Object.fromEntries(
              Array.from({ length: 12 }, (_, i) => [
                String(i + 1),
                "Lớp " + (i + 1),
              ]),
            ),
            other: "Khác / chưa ghi khối",
          })}
          {select("subject", "Môn học", "Tất cả môn", subjectOptions)}
          {select("mode", "Chế độ", "Tất cả chế độ", {
            practice: "Luyện tập",
            test: "Kiểm tra",
          })}
          {select("state", "Trạng thái", "Tất cả trạng thái", {
            ongoing: "Đang mở",
            upcoming: "Sắp mở",
            ended: "Đã kết thúc",
          })}
          {select("access", "Phạm vi", "Tất cả đề", {
            public: "Công khai",
            class: "Theo lớp",
          })}
          {select("dateBy", "Lọc theo ngày", "Ngày tạo đề", {
            startAt: "Ngày mở đề",
          })}
          <label>
            Từ ngày
            <input
              type="date"
              max={value("to") || undefined}
              value={value("from")}
              onChange={(e) => change("from", e.target.value)}
            />
          </label>
          <label>
            Đến ngày
            <input
              type="date"
              min={value("from") || undefined}
              value={value("to")}
              onChange={(e) => change("to", e.target.value)}
            />
          </label>
        </div>
        {invalid && (
          <p role="alert">Ngày kết thúc phải bằng hoặc sau ngày bắt đầu.</p>
        )}
      </section>
      {!invalid && <State loading={q.isLoading || pending} error={q.error} />}
      {!invalid && !pending && q.data && (
        <section className="panel">
          <strong role="status">
            {q.data.total} đề thi{filtered ? " phù hợp" : ""}
          </strong>
          {q.data.items.map((e) => (
            <div className="line" key={e._id}>
              <div>
                <Link to={"/app/exams/" + e._id}>{e.title}</Link>
                <small>
                  {[
                    e.gradeLevel && "Khối " + e.gradeLevel,
                    e.subject,
                    e.settings.mode === "practice" ? "Luyện tập" : "Kiểm tra",
                    value("dateBy") === "startAt"
                      ? e.startAt
                        ? "Mở " + examDates.format(new Date(e.startAt))
                        : "Không hẹn ngày mở"
                      : e.createdAt &&
                        "Tạo " + examDates.format(new Date(e.createdAt)),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </small>
                <small>
                  {e.code} ·{" "}
                  {e.examType === "public" ? "Tự do" : e.classNames.join(", ")}{" "}
                  · {e.duration} phút · {e.questionCount} câu · {e.participants} bài làm
                  {" · "}{e.settings.attemptLimit === 0 ? "Không giới hạn" : "Tối đa " + e.settings.attemptLimit + " lượt"}
                </small>
              </div>
              <span className="badge">
                {e.state === "published"
                  ? "Sắp mở"
                  : e.state === "ongoing"
                    ? "Đang mở"
                    : labels[e.state]}
              </span>
            </div>
          ))}
          {!q.data.total && (
            <Empty>
              {filtered
                ? "Không tìm thấy đề phù hợp. Hãy thử bỏ bớt điều kiện lọc."
                : "Chưa có đề thi."}
            </Empty>
          )}
          <Pager
            page={page}
            set={(n) => change("page", String(n))}
            total={q.data.total}
          />
        </section>
      )}
    </>
  );
}
export function ExamDetail() {
  const { id } = useParams(),
    path = "/exams/" + id,
    teacher = session((s) => s.user?.role === "teacher"),
    nav = useNavigate(),
    q = useData<Exam>(path),
    v = q.data;
  if (!v) return <State loading={q.isLoading} error={q.error} />;
  return (
    <>
      <Head title={v.title} eyebrow={labels[v.state]} />
      <section className="panel">
        <strong>
          {[
            v.subject,
            v.gradeLevel && "Khối " + v.gradeLevel,
            v.examType === "public" ? "Công khai" : "Theo lớp",
          ]
            .filter(Boolean)
            .join(" · ")}
        </strong>
        <p>{v.description}</p>
        <p>
          {v.questionCount} câu · {v.duration} phút · {v.maxScore} điểm · Điểm
          đạt {v.passScore}
        </p>
        <p>
          Mở {date(v.startAt)} · Đóng {date(v.endAt)}
        </p>
        <AttemptLimit exam={v} />
        <p>{v.instructions}</p>
        <p>
          Mã đề <code>{v.code}</code>
        </p>
        {v.examType === "public" && v.status === "published" && (
          <Link to={"/join/" + v.code}>Liên kết tham gia</Link>
        )}
        <div className="actions">
          {teacher && v.status === "trashed" ? (
            <button
              onClick={() =>
                task(
                  () => api.post(path + "/restore"),
                  "Đã khôi phục về bản nháp",
                )
              }
            >
              Khôi phục
            </button>
          ) : teacher ? (
            <>
              <Link
                className="button primary"
                to={path.replace("/exams", "/app/exams") + "/edit"}
              >
                Chỉnh sửa
              </Link>
              {v.status !== "published" && (
                <Confirm
                  label="Xuất bản"
                  onConfirm={() =>
                    task(() => api.post(path + "/publish"), "Đã xuất bản")
                  }
                />
              )}
              <details className="more-exam">
                <summary>Thao tác khác</summary>
                <div className="actions">
                  {" "}
                  <button
                    onClick={() =>
                      task(async () => {
                        const r = await api.post(path + "/copy");
                        nav("/app/exams/" + r.data._id);
                      }, "Đã nhân bản")
                    }
                  >
                    Nhân bản
                  </button>
                  <Confirm
                    danger
                    label="Xóa đề"
                    onConfirm={() =>
                      task(async () => {
                        await api.delete(path);
                        nav("/app/exams");
                      }, "Đã chuyển đề vào thùng rác")
                    }
                  />
                  <Confirm
                    danger
                    label="Lưu trữ"
                    onConfirm={() =>
                      task(() => api.post(path + "/archive"), "Đã lưu trữ")
                    }
                  />
                </div>
              </details>
            </>
          ) : (
            <button
              className="primary"
              disabled={v.state !== "ongoing" || v.canStart === false}
              onClick={() =>
                task(async () => {
                  const r = await api.post(path + "/start");
                  nav("/attempt/" + r.data._id);
                }, "")
              }
            >
              {v.canStart === false ? "Đã hết lượt làm bài" : "Bắt đầu / tiếp tục"}
            </button>
          )}
        </div>
      </section>
      {teacher && <ExamReports exam={v} />}
    </>
  );
}
