import { Status } from "../components/Workspace";
import { Download } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { Head, State, Pager, Empty, date } from "../components/ui";
import { api, task, useData, session } from "../services/api";
import type { Page, Row } from "../types";
export function Results() {
  const teacher = session((s) => s.user?.role === "teacher"),
    [order, sort] = useState(""),
    [page, setPage] = useState(1),
    [filters, set] = useState(() => location.search.slice(1)),
    q = useData<Page<Row>>("/results?limit=20&page=" + page + "&" + filters);
  return (
    <>
      <Head
        title={
          teacher && new URLSearchParams(filters).get("legacy") === "1"
            ? "Kết quả lịch sử"
            : "Kết quả luyện tập"
        }
      >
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
            <Download size={17} /> Xuất Excel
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
            const student = new URLSearchParams(filters).get("studentId");
            if (student) p.set("studentId", student);
            set(p.toString());
            setPage(1);
          }}
        >
          <label>
            Nguồn dữ liệu
            <select
              name="legacy"
              defaultValue={new URLSearchParams(filters).get("legacy") ?? ""}
            >
              <option value="">Luyện tập</option>
              <option value="1">Lịch sử trước nâng cấp</option>
            </select>
          </label>
          <label>
            Học sinh
            <input
              defaultValue={new URLSearchParams(filters).get("search") || ""}
              maxLength={100}
              name="search"
              placeholder="Tìm theo họ tên"
            />
          </label>
          <FilterSelect label="Lớp" name="classId" path="/classes" />
          <FilterSelect label="Bộ câu hỏi" name="examId" path="/exams" />
          <label>
            Trạng thái
            <select name="status">
              <option value="">Tất cả</option>
              <option value="active">Đang luyện tập</option>
              <option value="submitted">Đã hoàn thành</option>
            </select>
          </label>
          <button className="primary">Lọc</button>
        </form>
      )}
      <State loading={q.isLoading} error={q.error} retry={q.refetch} />
      {q.data && (
        <section className="panel">
          <div className="section-title">
            <h2>{q.data.total} kết quả</h2>
            <select
              aria-label="Sắp xếp trong trang"
              value={order}
              onChange={(e) => sort(e.target.value)}
            >
              <option value="">Mới nhất</option>
              <option value="desc">Điểm giảm dần</option>
              <option value="asc">Điểm tăng dần</option>
            </select>
          </div>
          {q.data.total > 20 && (
            <small>Sắp xếp điểm trong trang hiện tại</small>
          )}
          {q.data.items.length > 0 && (
            <div className="exam-table-scroll">
              <table className="library-table results">
                <thead>
                  <tr>
                    {[
                      "Học sinh",
                      "Bộ câu hỏi",
                      "Điểm",
                      "Bắt đầu",
                      "Hoàn thành",
                      "Thời lượng",
                      "Trạng thái",
                      "Thao tác",
                    ].map((t) => (
                      <th key={t}>{t}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {[...q.data.items]
                    .sort((a, b) =>
                      !order
                        ? 0
                        : a.score == null
                          ? Number(b.score != null)
                          : b.score == null
                            ? -1
                            : (a.score - b.score) * (order === "asc" ? 1 : -1),
                    )
                    .map((r) => {
                      const seconds =
                        r.startedAt && r.submittedAt
                          ? Math.floor(
                              (Date.parse(r.submittedAt) -
                                Date.parse(r.startedAt)) /
                                1000,
                            )
                          : null;
                      return (
                        <tr key={r._id}>
                          <td>
                            <strong>{r.name}</strong>
                          </td>
                          <td>{r.title}</td>
                          <td>
                            <strong className="score">
                              {r.score != null
                                ? r.score + " / " + r.maxScore
                                : "—"}
                            </strong>
                          </td>
                          <td>{date(r.startedAt)}</td>
                          <td>{date(r.submittedAt)}</td>
                          <td>
                            {seconds === null
                              ? "—"
                              : Math.floor(seconds / 60) +
                                " phút " +
                                (seconds % 60) +
                                " giây"}
                          </td>
                          <td>
                            <Status value={r.status}>
                              {r.status === "submitted"
                                ? "Đã hoàn thành"
                                : "Đang luyện tập"}
                            </Status>
                          </td>
                          <td>
                            {r.status === "submitted" ? (
                              <Link to={"/result/" + r._id}>Xem bài</Link>
                            ) : teacher ? (
                              "—"
                            ) : (
                              <Link to={"/attempt/" + r._id}>Tiếp tục</Link>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          )}
          {!q.data.total && <Empty>Chưa có phiên phù hợp.</Empty>}
          <Pager page={page} set={setPage} total={q.data.total} />
        </section>
      )}
    </>
  );
}
export function FilterSelect({
  label,
  name,
  path,
  onChange,
}: {
  label: string;
  name: string;
  path: string;
  onChange?: (id: string) => void;
}) {
  const [selected, pick] = useState(
    new URLSearchParams(location.search).get(name) || "",
  );
  const [page, set] = useState(1),
    q = useData<Page<Row>>(path + "?limit=20&page=" + page);
  return (
    <div>
      <label>
        {label}
        <select
          name={name}
          value={selected}
          onChange={(e) => {
            pick(e.target.value);
            onChange?.(e.target.value);
          }}
        >
          <option value="">{onChange ? "Chọn mục" : "Tất cả"}</option>
          {selected && !q.data?.items.some((r) => r._id === selected) && (
            <option value={selected}>Đang lọc theo lựa chọn</option>
          )}
          {q.data?.items.map((r) => (
            <option key={r._id} value={r._id}>
              {r.title || r.name}
            </option>
          ))}
        </select>
      </label>
      <State error={q.error} />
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
