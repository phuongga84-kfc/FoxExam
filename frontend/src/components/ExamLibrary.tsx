import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Folder as FolderIcon, FileText } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { api, task, toast, cache, useData, get } from "../services/api";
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
  const nav=useNavigate();
  const [menu,setMenu]=useState<{exam:Exam;x:number;y:number}|null>(null);
  const menuRef=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    if(!menu)return;
    const element=menuRef.current!;
    element.style.left=Math.max(0,Math.min(menu.x,innerWidth-element.offsetWidth))+"px";
    element.style.top=Math.max(0,Math.min(menu.y,innerHeight-element.offsetHeight))+"px";
    element.querySelector("button")?.focus();
    const close=()=>setMenu(null);
    const outside=(e:PointerEvent)=>{if(!element.contains(e.target as Node))close()};
    window.addEventListener("pointerdown",outside);
    window.addEventListener("resize",close);
    return ()=>{window.removeEventListener("pointerdown",outside);window.removeEventListener("resize",close)};
  },[menu]);
  function menuActions(e:Exam){
    const path="/exams/"+e._id;
    if(trash)return [{label:"Khôi phục",run:()=>task(()=>api.post(path+"/restore"),"Đã khôi phục về bản nháp")}];
    const published=e.status==="published";
    return [
      {label:published?"Hủy xuất bản":"Xuất bản",run:()=>task(()=>api.post(path+(published?"/unpublish":"/publish")),published?"Đã hủy xuất bản":"Đã xuất bản")},
      {label:"Sao chép liên kết",run:()=>task(()=>navigator.clipboard.writeText(location.origin+(e.examType==="public"?"/join/"+e.code:"/app"+path)),"Đã sao chép liên kết")},
      {label:"Chỉnh sửa",run:()=>nav("/app"+path+"/edit")},
      {label:"Nhân bản",run:()=>task(async()=>{const r=await api.post(path+"/copy");nav("/app/exams/"+r.data._id)},"Đã nhân bản")},
      {label:"Xóa đề",run:()=>{if(window.confirm("Chuyển đề này vào thùng rác?"))return task(async()=>{await api.delete(path);choose(ids=>ids.filter(id=>id!==e._id));setPage(1)},"Đã chuyển đề vào thùng rác")}},
    ];
  }
  async function deleteSelected(){
    const ids=[...selected];
    const results=await Promise.allSettled(ids.map(id=>api.delete("/exams/"+id)));
    const failed=ids.filter((_,i)=>results[i].status==="rejected");
    choose(failed);
    if(!failed.length)setPage(1);
    await cache.invalidateQueries();
    toast(failed.length?"Không xóa được "+failed.length+" đề. Các đề này vẫn được chọn.":"Đã chuyển "+ids.length+" đề vào thùng rác",!!failed.length);
  }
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
            <Confirm danger label={"Xóa "+selected.length+" đề đã chọn"} onConfirm={deleteSelected}/>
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
                    <th>Cập nhật</th>
                  </tr>
                </thead>
                <tbody>
                  {list.data.exams.map((e) => (
                    <tr key={e._id} onContextMenu={event=>{event.preventDefault();setMenu({exam:e,x:event.clientX,y:event.clientY})}}>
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
                        <button className="exam-options" aria-label={"Tùy chọn "+e.title} aria-haspopup="menu" onClick={event=>{
                          const rect=event.currentTarget.getBoundingClientRect();
                          setMenu({exam:e,x:rect.left,y:rect.bottom});
                        }}>⋯</button>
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
                      <td>{date(e.updatedAt)}</td>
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
      {menu && <div ref={menuRef} role="menu" aria-label={menu.exam.title} className="exam-context-menu"
        style={{left:menu.x,top:menu.y}} onBlur={event=>{if(!event.currentTarget.contains(event.relatedTarget))setMenu(null)}}
        onKeyDown={event=>{
          if(event.key==="Escape"){setMenu(null);return}
          if(event.key==="ArrowDown" || event.key==="ArrowUp"){
            event.preventDefault();
            const items=Array.from(event.currentTarget.querySelectorAll("button"));
            items[(items.indexOf(document.activeElement as HTMLButtonElement)+(event.key==="ArrowDown"?1:-1)+items.length)%items.length].focus();
          }
        }}>
        {menuActions(menu.exam).map(item=><button role="menuitem" key={item.label} onClick={()=>{setMenu(null);void item.run()}}>{item.label}</button>)}
      </div>}
    </>
  );
}
