import { useState, useRef, useEffect } from "react";
import { createPortal } from "react-dom";
import { FileUp, TriangleAlert, Check } from "lucide-react";
import { api, message } from "../services/api";
import type { Question, Section } from "../types";
import { RichText, WordPreview } from "./RichText";
import "./word.css";
type Row = {
  num: number;
  part: number;
  question: Question;
  states: (boolean | null)[];
  issues: string[];
  confidence: Record<string, string>;
  skip?: boolean;
  checked?: boolean;
};
type Paper = {
  items: Row[];
  parts: { title: string; material: string; key: string }[];
  warnings: string[];
  images: number;
  formulas: number;
  source: string;
  title?: string;
  duration?: number;
  subject?: string;
  gradeLevel?: string;
  instructions?: string;
};
const names = {
  single: "Trắc nghiệm",
  multiple: "Nhiều đáp án",
  boolean: "Đúng/sai",
  short: "Trả lời ngắn",
  essay: "Tự luận",
};
const missing = ({ question: q, states }: Row) =>
  q.type === "boolean"
    ? q.options.length !== 4 || q.options.some((_, i) => states[i] == null)
    : q.type === "short"
      ? !q.accepted?.every((a) => a.trim()) || !q.accepted.length
      : q.type !== "essay" && !q.correct.length;
const invalid = (r: Row) =>
  missing(r) ||
  !r.question.points ||
  !r.question.text.trim() ||
  r.question.options.some((o) => !o.trim()) ||
  (["single", "multiple"].includes(r.question.type) &&
    r.question.options.length < 2);
const review = (r: Row) => invalid(r) || (!r.checked && !!r.issues.length);
const base = "/word-imports";
export function WordImport({
  existing,
  apply,
  currentCount,
  problem,
}: {
  existing: boolean;
  currentCount: number;
  problem: string;
  apply: (
    p: Paper,
    questions: Question[],
    sections: Section[],
    append: boolean,
  ) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null),
    input = useRef<HTMLInputElement>(null),
    job = useRef(""),
    controller = useRef<AbortController | null>(null),
    stem = useRef<HTMLTextAreaElement>(null);
  const [file, setFile] = useState<File>(),
    [paper, set] = useState<Paper>(),
    [stage, status] = useState(""),
    [error, fail] = useState(""),
    [idx, go] = useState(0),
    [saving, save] = useState(false),
    [append, mode] = useState(existing);
  function cancel() {
    controller.current?.abort();
    if (job.current) void api.delete(job.current).catch(() => {});
    job.current = "";
  }
  useEffect(() => cancel, []);
  function close() {
    if (saving) return;
    cancel();
    dialog.current?.close();
    set(undefined);
    setFile(undefined);
    status("");
    fail("");
  }
  async function start(f?: File) {
    if (!f || saving) return;
    cancel();
    dialog.current?.showModal();
    setFile(f);
    set(undefined);
    go(0);
    fail("");
    status("");
    mode(existing);
    const c = new AbortController();
    controller.current = c;
    const signal = c.signal;
    try {
      if (!/\.docx?$/i.test(f.name) || !f.size || f.size > 10485760)
        throw Error("Chọn DOCX hoặc DOC tối đa 10 MB.");
      status("Đang tải tài liệu");
      const { data } = await api.post(base, f, {
        signal,
        params: { name: f.name },
        headers: { "Content-Type": f.type || "application/octet-stream" },
      });
      const url = base + "/" + data.id;
      if (signal.aborted) {
        void api.delete(url);
        return;
      }
      job.current = url;
      while (!signal.aborted) {
        const { data } = await api.get(url, { signal });
        if (signal.aborted) return;
        if (data.error) throw Error(data.error);
        status(data.stage);
        if (data.result) {
          set(data.result);
          return;
        }
        await new Promise((r) => setTimeout(r, 350));
      }
    } catch (e) {
      if (!signal.aborted) {
        status("");
        fail("Không đọc được tệp. " + message(e));
        cancel();
      }
    }
  }
  const rows = paper?.items ?? [],
    row = rows[idx],
    q = row?.question;
  const chosen = rows.filter((r) => !r.skip),
    pending = chosen.filter(review);
  function replace(items: Row[]) {
    if (paper) set({ ...paper, items });
  }
  function edit(v: Partial<Row>) {
    fail("");
    replace(
      rows.map((r, i) => (i === idx ? { ...r, checked: false, ...v } : r)),
    );
  }
  function change(v: Partial<Question>) {
    edit({ question: { ...q, ...v } });
  }
  function restructure(split: boolean) {
    const list = rows.slice(),
      next = list[idx + 1];
    if (split) {
      const at = stem.current?.selectionStart ?? 0;
      if (!at || at === q.text.length) {
        fail("Đặt con trỏ ở vị trí cần tách trong nội dung câu.");
        stem.current?.focus();
        return;
      }
      list.splice(
        idx,
        1,
        {
          ...row,
          checked: false,
          issues: ["Bổ sung đáp án sau khi tách"],
          question: {
            ...q,
            text: q.text.slice(0, at),
            options: [],
            correct: [],
            accepted: undefined,
            essay: q.essay
              ? { ...q.essay, reference: "", rubric: [] }
              : undefined,
            explanation: "",
          },
          states: [],
        },
        {
          ...row,
          checked: false,
          issues: ["Kiểm tra câu sau khi tách"],
          question: { ...q, text: q.text.slice(at) },
        },
      );
    } else {
      if (!next) return;
      const b = next.question;
      list.splice(idx, 2, {
        ...row,
        checked: false,
        issues: ["Kiểm tra đáp án và điểm sau khi gộp"],
        question: {
          ...q,
          text: [
            q.text,
            b.text,
            ...(q.options.length ? b.options : []),
            b.essay?.reference,
            b.accepted?.join(" | "),
          ]
            .filter(Boolean)
            .join("\n"),
          options: q.options.length ? q.options : b.options,
          explanation: [q.explanation, b.explanation]
            .filter(Boolean)
            .join("\n"),
        },
      });
    }
    fail("");
    replace(list);
  }
  async function commit() {
    if (!paper || !chosen.length || saving) return;
    if (pending.length) {
      go(rows.indexOf(pending[0]));
      fail("Bổ sung dữ liệu và xác nhận các câu cần kiểm tra.");
      return;
    }
    if (append && problem) {
      fail(
        "Hãy sửa văn bản đề hiện tại trước khi nối câu hoặc chọn thay nội dung.",
      );
      return;
    }
    if (chosen.length + (append ? currentCount : 0) > 200) {
      fail("Mỗi đề tối đa 200 câu. Hãy chọn ít câu hơn.");
      return;
    }
    if (
      existing &&
      !append &&
      !window.confirm("Thay toàn bộ nội dung đề hiện tại bằng các câu đã chọn?")
    )
      return;
    const sections: Section[] = [],
      questions: Question[] = [];
    paper.parts.forEach((p, i) => {
      const group = chosen.filter((r) => r.part === i);
      if (!group.length) return;
      if (p.title || p.material || paper.parts.length > 1)
        sections.push({
          title: p.title || "Tư liệu chung",
          material: p.material || undefined,
          count: group.length,
          group: "",
        });
      questions.push(...group.map((r) => r.question));
    });
    save(true);
    try {
      const { data } = await api.post(job.current + "/confirm", {
        questions,
        sections,
      });
      job.current = "";
      apply(
        { ...paper, title: paper.title || file?.name.replace(/\.docx?$/i, "") },
        data.questions,
        data.sections,
        append,
      );
      close();
    } catch (e) {
      fail(message(e));
    } finally {
      save(false);
    }
  }
  const drop = {
    onDragOver: (e: React.DragEvent) => e.preventDefault(),
    onDrop: (e: React.DragEvent) => {
      e.preventDefault();
      void start(e.dataTransfer.files[0]);
    },
  };
  return (
    <>
      <button
        type="button"
        {...drop}
        onClick={() => {
          mode(existing);
          dialog.current?.showModal();
        }}
      >
        <FileUp size={16} /> Tạo đề từ Word
      </button>
      <input
        ref={input}
        hidden
        type="file"
        accept=".docx,.doc"
        onChange={(e) => {
          void start(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      {createPortal(
        <dialog
          className="word-import"
          aria-label="Nhập đề từ Word"
          ref={dialog}
          onCancel={(e) => {
            e.preventDefault();
            close();
          }}
          {...drop}
        >
          <header>
            <strong>Nhập đề từ Word</strong>
            {file && (
              <small>
                {file.name} · {(file.size / 1024).toFixed(1)} KB
              </small>
            )}
            <button disabled={saving} onClick={() => input.current?.click()}>
              {file ? "Thay tệp" : "Chọn tệp"}
            </button>
            <button disabled={saving} onClick={close}>
              Hủy
            </button>
          </header>
          {!file && (
            <button
              className="word-drop"
              onClick={() => input.current?.click()}
            >
              <FileUp size={38} />
              Kéo thả tài liệu vào đây
              <small>DOCX hoặc DOC · tối đa 10 MB · tự động phân tích</small>
            </button>
          )}
          {stage && !paper && (
            <p role="status">
              {stage} <progress />
            </p>
          )}
          {error && (
            <div role="alert">
              {error}{" "}
              {!paper && <button onClick={() => start(file)}>Thử lại</button>}
            </div>
          )}
          {paper && row && (
            <WordPreview.Provider value={job.current}>
              <div className="word-summary" role="status">
                <strong>Hoàn tất · {rows.length} câu</strong>
                <span>{paper.parts.length} phần</span>
                {Object.entries(names).map(([key, name]) => (
                  <span key={key}>
                    {name} {rows.filter((r) => r.question.type === key).length}
                  </span>
                ))}
                <span>
                  {paper.images} ảnh · {paper.formulas} công thức
                </span>
                <button
                  onClick={() => go(rows.findIndex(review))}
                  disabled={!rows.some(review)}
                >
                  {rows.filter(review).length} cần kiểm tra ·{" "}
                  {rows.filter(missing).length} thiếu đáp án
                </button>
              </div>
              {paper.warnings.map((w, i) => (
                <small key={i}>{w} </small>
              ))}
              <div className="word-body">
                <aside>
                  <details open={window.innerWidth > 850}>
                    <summary>Đối chiếu bản Word</summary>
                    <div className="word-source">
                      {paper.source.replace(
                        /\[\[ảnh:[^\]]+\]\]/g,
                        "[Hình ảnh]",
                      )}
                    </div>
                  </details>
                  <label>
                    <input
                      type="checkbox"
                      checked={chosen.length === rows.length}
                      onChange={(e) =>
                        replace(
                          rows.map((r) => ({ ...r, skip: !e.target.checked })),
                        )
                      }
                    />{" "}
                    Chọn tất cả
                  </label>
                  {rows.map((r, i) => (
                    <div key={i}>
                      <input
                        aria-label={"Chọn câu " + (i + 1)}
                        type="checkbox"
                        checked={!r.skip}
                        onChange={() =>
                          replace(
                            rows.map((x) =>
                              x === r ? { ...x, skip: !r.skip } : x,
                            ),
                          )
                        }
                      />
                      <button
                        aria-current={idx === i}
                        onClick={() => {
                          go(i);
                          fail("");
                        }}
                      >
                        {review(r) ? (
                          <TriangleAlert size={15} />
                        ) : (
                          <Check size={15} />
                        )}{" "}
                        {i + 1}.{" "}
                        {r.question.text
                          .replace(/\[\[ảnh:[^\]]+\]\]/g, "[Ảnh]")
                          .replace(/\$[^$]+\$/g, "[Công thức]")
                          .slice(0, 38)}
                      </button>
                    </div>
                  ))}
                </aside>
                <section key={idx}>
                  <div className="actions">
                    <strong>Câu {idx + 1}</strong>
                    <select
                      aria-label="Phần"
                      value={row.part}
                      onChange={(e) => edit({ part: +e.target.value })}
                    >
                      {paper.parts.map((p, i) => (
                        <option key={i} value={i}>
                          {"Phần " +
                            (p.key || i + 1) +
                            (p.title ? " · " + p.title : "")}
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label="Loại câu nhập"
                      value={q.type}
                      onChange={(e) => {
                        const type = e.target.value as Question["type"];
                        const open = type === "short" || type === "essay";
                        edit({
                          states: [],
                          issues: ["Kiểm tra sau khi đổi loại"],
                          question: {
                            ...q,
                            type,
                            text: open
                              ? [q.text, ...q.options].join("\n")
                              : q.text,
                            correct: [],
                            options: open
                              ? []
                              : type === "boolean"
                                ? Array.from(
                                    { length: 4 },
                                    (_, i) => q.options[i] ?? "",
                                  )
                                : q.options.length
                                  ? q.options
                                  : ["", ""],
                            accepted: type === "short" ? [""] : undefined,
                            essay:
                              type === "essay"
                                ? {
                                    instructions: "",
                                    reference: "",
                                    rubric: [],
                                    strictness: "tiêu chuẩn",
                                    limit: 5000,
                                    ai: false,
                                  }
                                : undefined,
                          },
                        });
                      }}
                    >
                      {Object.entries(names).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </div>
                  {row.issues.length > 0 && !row.checked && (
                    <p className="word-notice">{row.issues.join(" · ")}</p>
                  )}
                  <details>
                    <summary>Độ tin cậy ban đầu</summary>
                    {Object.values(row.confidence).map((v, i) => (
                      <small key={i}>
                        {
                          [
                            "Loại",
                            "Nội dung",
                            "Phương án",
                            "Đáp án",
                            "Điểm",
                            "Công thức",
                            "Ảnh",
                            "Lời giải",
                          ][i]
                        }{" "}
                        · {v}　
                      </small>
                    ))}
                  </details>
                  {paper.parts[row.part].material && (
                    <details>
                      <summary>Tư liệu dùng chung</summary>
                      <RichText value={paper.parts[row.part].material} />
                    </details>
                  )}
                  <label>
                    Nội dung câu
                    <textarea
                      ref={stem}
                      rows={3}
                      value={q.text}
                      onChange={(e) => change({ text: e.target.value })}
                    />
                  </label>
                  <RichText value={q.text} />
                  {q.type === "boolean" && q.options.length < 4 && (
                    <button
                      onClick={() => change({ options: [...q.options, ""] })}
                    >
                      Thêm mệnh đề
                    </button>
                  )}
                  {q.options.map((o, i) => (
                    <div key={i}>
                      <div className="word-option">
                        {q.type === "boolean" ? (
                          <select
                            aria-label={"Ý " + (i + 1)}
                            value={String(row.states[i] ?? "")}
                            onChange={(e) => {
                              const states = row.states.slice();
                              states[i] =
                                e.target.value === ""
                                  ? null
                                  : e.target.value === "true";
                              edit({
                                states,
                                question: {
                                  ...q,
                                  correct: states.flatMap((s, j) =>
                                    s ? [j] : [],
                                  ),
                                },
                              });
                            }}
                          >
                            <option value="">Chưa rõ</option>
                            <option value="true">Đúng</option>
                            <option value="false">Sai</option>
                          </select>
                        ) : (
                          <input
                            aria-label={"Đáp án đúng " + (i + 1)}
                            type={q.type === "single" ? "radio" : "checkbox"}
                            checked={q.correct.includes(i)}
                            onChange={(e) =>
                              change({
                                correct:
                                  q.type === "single"
                                    ? [i]
                                    : e.target.checked
                                      ? [...q.correct, i]
                                      : q.correct.filter((j) => j !== i),
                              })
                            }
                          />
                        )}
                        <textarea
                          aria-label={"Phương án " + (i + 1)}
                          rows={1}
                          value={o}
                          onChange={(e) =>
                            change({
                              options: q.options.map((v, j) =>
                                i === j ? e.target.value : v,
                              ),
                            })
                          }
                        />
                        {q.options.length > (q.type === "boolean" ? 4 : 2) && (
                          <button
                            aria-label={"Xóa phương án " + (i + 1)}
                            onClick={() =>
                              edit({
                                states: row.states.filter((_, j) => j !== i),
                                question: {
                                  ...q,
                                  options: q.options.filter((_, j) => j !== i),
                                  correct: q.correct
                                    .filter((j) => j !== i)
                                    .map((j) => (j > i ? j - 1 : j)),
                                },
                              })
                            }
                          >
                            ×
                          </button>
                        )}
                      </div>
                      {/[⟪$]|\[\[ảnh:/.test(o) && <RichText value={o} />}
                    </div>
                  ))}
                  {["single", "multiple"].includes(q.type) &&
                    q.options.length < 12 && (
                      <button
                        onClick={() => change({ options: [...q.options, ""] })}
                      >
                        Thêm phương án
                      </button>
                    )}
                  {q.type === "short" && (
                    <label>
                      Đáp án ngắn
                      <input
                        value={q.accepted?.join("|") ?? ""}
                        onChange={(e) =>
                          change({ accepted: e.target.value.split("|") })
                        }
                      />
                    </label>
                  )}
                  {q.essay && (
                    <>
                      {q.essay.rubric.map((criterion, k) => (
                        <div className="word-option" key={k}>
                          <label>
                            Tiêu chí
                            <input
                              value={criterion.name}
                              onChange={(e) =>
                                change({
                                  essay: {
                                    ...q.essay!,
                                    rubric: q.essay!.rubric.map((v, i) =>
                                      i === k
                                        ? { ...v, name: e.target.value }
                                        : v,
                                    ),
                                  },
                                })
                              }
                            />
                          </label>
                          <label>
                            Điểm tiêu chí
                            <input
                              type="number"
                              value={criterion.maxScore}
                              onChange={(e) =>
                                change({
                                  essay: {
                                    ...q.essay!,
                                    rubric: q.essay!.rubric.map((v, i) =>
                                      i === k
                                        ? { ...v, maxScore: +e.target.value }
                                        : v,
                                    ),
                                  },
                                })
                              }
                            />
                          </label>
                        </div>
                      ))}
                      <label>
                        Đáp án tham khảo
                        <textarea
                          value={q.essay.reference}
                          onChange={(e) =>
                            change({
                              essay: { ...q.essay!, reference: e.target.value },
                            })
                          }
                        />
                      </label>
                    </>
                  )}
                  <label>
                    Lời giải
                    <textarea
                      value={q.explanation}
                      onChange={(e) => change({ explanation: e.target.value })}
                    />
                  </label>
                  <RichText value={q.explanation} />
                  <label>
                    Điểm / trọng số
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={q.points || ""}
                      onChange={(e) => change({ points: +e.target.value })}
                    />
                  </label>
                  <div className="actions">
                    <button onClick={() => restructure(true)}>
                      Tách tại con trỏ
                    </button>
                    <button
                      disabled={!rows[idx + 1]}
                      onClick={() => restructure(false)}
                    >
                      Gộp câu sau
                    </button>
                    <button
                      disabled={rows.length === 1}
                      onClick={() => {
                        replace(rows.filter((r) => r !== row));
                        go(Math.max(0, idx - 1));
                      }}
                    >
                      Xóa câu
                    </button>
                    {!!row.issues.length && (
                      <button
                        disabled={invalid(row) || row.checked}
                        onClick={() => {
                          edit({ checked: true });
                          fail("");
                        }}
                      >
                        {row.checked ? "Đã xác nhận" : "Xác nhận câu"}
                      </button>
                    )}
                  </div>
                </section>
              </div>
              <footer>
                {existing && (
                  <select
                    aria-label="Cách nhập"
                    disabled={saving}
                    value={append ? "add" : "replace"}
                    onChange={(e) => mode(e.target.value === "add")}
                  >
                    <option value="add">Thêm vào đề hiện tại</option>
                    <option value="replace">Thay nội dung đề</option>
                  </select>
                )}
                <small>
                  Trọng số mặc định khi thiếu điểm · 1 hoặc 0,5 cho trả lời ngắn
                </small>
                <span>{pending.length} câu cần kiểm tra</span>
                <button
                  className="primary"
                  disabled={saving || !chosen.length}
                  onClick={commit}
                >
                  Nhập {chosen.length} câu
                </button>
              </footer>
            </WordPreview.Provider>
          )}
        </dialog>,
        document.body,
      )}
    </>
  );
}
