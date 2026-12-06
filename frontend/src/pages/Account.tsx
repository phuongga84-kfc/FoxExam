import { useState } from "react";
import { Link } from "react-router-dom";
import { Head, State, Pager, Empty, date } from "../components/ui";
import { api, task, useData, session } from "../services/api";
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
