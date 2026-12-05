import { useState } from "react";
import { Link } from "react-router-dom";
import { Folder as FolderIcon, FileText } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { api, task, useData, get } from "../services/api";
import { Head, Pager, State, Empty, Confirm, labels, date } from "./ui";
import type { Exam, Page } from "../types";
type Folder = { _id: string; name: string };
export function ExamLibrary() {
  const [folder, open] = useState(""),
    [trash,setTrash]=useState(false),
    [search, find] = useState(""),
    [page, setPage] = useState(1),
    [selected, choose] = useState<string[]>([]),
    [dest, to] = useState(""),
    [name, setName] = useState(""),
    [rename, setRename] = useState(false);
  const query = new URLSearchParams({
    page: String(page),
    limit: "20",
    search,
  });
  if(trash)query.set("trash","1");
  if (folder) query.set("folder", folder);
  const list = useData<{ folders: Folder[]; exams: Exam[]; total: number }>(
    "/library?" + query,
  );
  const dirs = useQuery({
    queryKey: ["folder-options"],
    queryFn: async () => {
      const rows: Folder[] = [];
      for (let p = 1; ; p++) {
        const batch = await get<Page<Folder>>("/folders?limit=100&page=" + p);
        rows.push(...batch.items);
        if (rows.length >= batch.total || !batch.items.length) return rows;
      }
    },
  });
  const current = dirs.data?.find((d) => d._id === folder);
  function browse(id: string) {
    open(id);
    find("");
    choose([]);
    setName("");
    setRename(false);
    setPage(1);
  }
  return (
    <>
      <Head title="Thư viện đề thi">
        <Link
          className="primary"
          to={"/app/exams/new" + (folder ? "?folder=" + folder : "")}
        >
          Tạo đề thi
        </Link>
      </Head>
      <section className="panel">
        <div className="actions">
          <button onClick={() => {setTrash(false);browse("")}}>Thư viện gốc</button><button aria-pressed={trash} onClick={()=>{browse("");setTrash(true)}}>Thùng rác</button>
          {current && <strong>/ {current.name}</strong>}
        </div>
        <label>
          Tìm trong thư mục
          <input
            type="search"
            value={search}
            onChange={(e) => {
              find(e.target.value);
              setPage(1);
              choose([]);
            }}
          />
        </label>
        {!trash && (!folder || rename) && (
          <form
            className="inlineform"
            onSubmit={async (e) => {
              e.preventDefault();
              if (
                await task(
                  () =>
                    rename
                      ? api.patch("/folders/" + folder, { name })
                      : api.post("/folders", { name }),
                  "Đã lưu thư mục",
                )
              ) {
                setName("");
                setRename(false);
              }
            }}
          >
            <label>
              Tên thư mục
              <input
                maxLength={120}
                value={name}
                required
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            <button>{rename ? "Lưu tên" : "Tạo thư mục"}</button>
          </form>
        )}
        {current && (
          <div className="actions">
            <button
              onClick={() => {
                setName(current.name);
                setRename(true);
              }}
            >
              Đổi tên thư mục
            </button>
            <Confirm
              danger
              label="Xóa thư mục và đưa đề về gốc"
              onConfirm={() =>
                task(async () => {
                  await api.delete("/folders/" + folder);
                  browse("");
                }, "Đã xóa thư mục")
              }
            />
          </div>
        )}
        {selected.length > 0 && (
          <div className="inlineform">
            <label>
              Chuyển tới
              <select value={dest} onChange={(e) => to(e.target.value)}>
                <option value="">Thư viện gốc</option>
                {dirs.data?.map((d) => (
                  <option key={d._id} value={d._id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </label>
            <button
              disabled={folder === dest}
              onClick={() =>
                task(async () => {
                  await api.post("/library/move", {
                    ids: selected,
                    folderId: dest || null,
                  });
                  choose([]);
                  setPage(1);
                }, "Đã chuyển đề")
              }
            >
              Chuyển {selected.length} đề
            </button>
          </div>
        )}
      </section>
      <State error={list.error || dirs.error} loading={list.isLoading} />
      {list.data && (
        <section className="panel">
          {list.data.folders.map((d) => (
            <button
              className="folder-item"
              key={d._id}
              onClick={() => browse(d._id)}
            >
              <FolderIcon size={20} />
              {d.name}
            </button>
          ))}
          {list.data.exams.length > 0 && (
            <div className="exam-table-scroll">
              <table className="library-table">
                <thead>
                  <tr>
                    <th>Chọn</th>
                    <th>Tên đề</th>
                    <th>Lượt làm</th>
                    <th>Trạng thái</th>
                    <th>Ai được phép làm?</th>
                    <th>Cập nhật</th><th>Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {list.data.exams.map((e) => (
                    <tr key={e._id}>
                      <td>
                        <input
                          aria-label={"Chọn " + e.title}
                          type="checkbox" disabled={trash}
                          checked={selected.includes(e._id)}
                          onChange={() =>
                            choose(
                              selected.includes(e._id)
                                ? selected.filter((i) => i !== e._id)
                                : [...selected, e._id],
                            )
                          }
                        />
                      </td>
                      <td>
                        <Link to={"/app/exams/" + e._id}>
                          <FileText size={15} /> {e.title}
                        </Link>
                      </td>
                      <td>{e.participants}</td>
                      <td>{labels[e.state]}</td>
                      <td>
                        {e.examType === "class"
                          ? e.classNames.join(", ")
                          : e.settings.allowGuest
                            ? "Tất cả mọi người"
                            : "Người đã đăng nhập"}
                      </td>
                      <td>{date(e.updatedAt)}</td><td>{trash?<button onClick={()=>task(()=>api.post("/exams/"+e._id+"/restore"),"Đã khôi phục về bản nháp")}>Khôi phục</button>:<Confirm danger label="Xóa đề" onConfirm={()=>task(()=>api.delete("/exams/"+e._id),"Đã chuyển đề vào thùng rác")}/>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {!list.data.total && (
            <Empty>Không tìm thấy thư mục hoặc đề thi.</Empty>
          )}
          <Pager
            page={page}
            total={list.data.total}
            set={(p) => {
              choose([]);
              setPage(p);
            }}
          />
        </section>
      )}
    </>
  );
}
