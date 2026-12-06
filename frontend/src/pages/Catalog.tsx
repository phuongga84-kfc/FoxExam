import { ExamLibrary } from "../components/ExamLibrary";
import { ExamReports } from "../components/ExamReports";
import { useState } from "react";
import { Link, useParams, useNavigate } from "react-router-dom";
import {
  Head,
  State,
  Confirm,
  Pager,
  labels,
  date,
  Empty,
} from "../components/ui";
import { session, useData, api, task } from "../services/api";
import { Rows } from "./Dashboard";
import type { Exam, Row, Page } from "../types";
export function Classes() {
  const teacher = session((s) => s.user?.role === "teacher"),
    [page, setPage] = useState(1),
    q = useData<Page<Row>>("/classes?page=" + page + "&limit=20");
  return (
    <>
      <Head title={teacher ? "Quản lý lớp học" : "Lớp học của tôi"} />
      <form
        className="panel inlineform"
        onSubmit={(e) => {
          e.preventDefault();
          const f = e.currentTarget,
            v = new FormData(f);
          void task(
            async () => {
              await api.post(
                teacher ? "/classes" : "/classes/join",
                teacher
                  ? { name: v.get("name"), description: v.get("description") }
                  : { code: v.get("code") },
              );
              f.reset();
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
        <button className="primary">{teacher ? "Tạo lớp" : "Tham gia"}</button>
      </form>
      <State loading={q.isLoading} error={q.error} />
      {q.data && (
        <section className="panel">
          <Rows
            rows={q.data.items}
            to={(r) => "/app/classes/" + r._id}
            empty="Danh sách lớp đang trống."
          />
          <Pager page={page} set={setPage} total={q.data.total} />
        </section>
      )}
    </>
  );
}
export function ClassDetail() {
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
    v = q.data;
  if (!v) return <State loading={q.isLoading} error={q.error} />;
  return (
    <>
      <Head title={v.name!} eyebrow="LỚP HỌC" />
      <section className="panel">
        <p>{v.description}</p>
        <p>
          {v.teacherName} · {v.memberCount} học sinh · {labels[v.status!]}
        </p>
        {teacher ? (
          <>
            <p>
              Mã tham gia <code>{v.joinCode}</code>
            </p>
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
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const v = Object.fromEntries(new FormData(e.currentTarget));
                void task(() => api.patch(path, v), "Đã cập nhật lớp");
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
              <button>Lưu thay đổi</button>
            </form>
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
        <section className="panel">
          <h2>Thành viên</h2>
          <State loading={members.isLoading} error={members.error} />
          {members.data?.items.map((m) => (
            <div className="line" key={m._id}>
              <div>
                <Link to={"/app/results?studentId=" + m._id + "&classId=" + id}>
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
    </>
  );
}
export function Exams() {
  const teacher = session((s) => s.user?.role === "teacher");
  return teacher ? <ExamLibrary /> : <StudentExams />;
}
function StudentExams() {
  const [page, setPage] = useState(1),
    q = useData<Page<Exam>>("/exams?page=" + page + "&limit=20");
  return (
    <>
      <Head title="Danh sách bài thi" />
      <State loading={q.isLoading} error={q.error} />
      {q.data && (
        <section className="panel">
          {q.data.items.map((e) => (
            <div className="line" key={e._id}>
              <div>
                <Link to={"/app/exams/" + e._id}>{e.title}</Link>
                <small>
                  {e.code} ·{" "}
                  {e.examType === "public" ? "Tự do" : e.classNames.join(", ")}{" "}
                  · {e.duration} phút · {e.questionCount} câu · {e.participants}{" "}
                  lượt
                </small>
              </div>
              <span className="badge">{labels[e.state]}</span>
            </div>
          ))}
          {!q.data.total && <Empty>Chưa có đề thi.</Empty>}
          <Pager page={page} set={setPage} total={q.data.total} />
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
        <p>{v.description}</p>
        <p>
          {v.questionCount} câu · {v.duration} phút · {v.maxScore} điểm · Điểm
          đạt {v.passScore}
        </p>
        <p>
          Mở {date(v.startAt)} · Đóng {date(v.endAt)}
        </p>
        <p>{v.instructions}</p>
        <p>
          Mã đề <code>{v.code}</code>
        </p>
        {v.examType === "public" && v.status === "published" && (
          <Link to={"/join/" + v.code}>Liên kết tham gia</Link>
        )}
        <div className="actions">
          {teacher && v.status==="trashed"? <button onClick={()=>task(()=>api.post(path+"/restore"),"Đã khôi phục về bản nháp")}>Khôi phục</button>:teacher ? (
            <>
              <Link
                className="button"
                to={path.replace("/exams", "/app/exams") + "/edit"}
              >
                Chỉnh sửa
              </Link>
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
              {v.status !== "published" && (
                <Confirm
                  label="Xuất bản"
                  onConfirm={() =>
                    task(() => api.post(path + "/publish"), "Đã xuất bản")
                  }
                />
              )}
              <Confirm danger label="Xóa đề" onConfirm={()=>task(async()=>{await api.delete(path);nav("/app/exams")},"Đã chuyển đề vào thùng rác")}/>
              <Confirm
                danger
                label="Lưu trữ"
                onConfirm={() =>
                  task(() => api.post(path + "/archive"), "Đã lưu trữ")
                }
              />
            </>
          ) : (
            <button
              className="primary"
              disabled={v.state !== "ongoing"}
              onClick={() =>
                task(async () => {
                  const r = await api.post(path + "/start");
                  nav("/attempt/" + r.data._id);
                }, "Đã mở bài thi")
              }
            >
              Bắt đầu / tiếp tục
            </button>
          )}
        </div>
      </section>
      {teacher && <ExamReports exam={v} />}
    </>
  );
}
