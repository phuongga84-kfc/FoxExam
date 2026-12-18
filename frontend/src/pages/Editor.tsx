import { useAuthorDraft } from "../components/useAuthorDraft";
import { useState, useEffect, useRef } from "react";
import { useParams, useNavigate, useBlocker } from "react-router-dom";
import { api, task, useData, get } from "../services/api";
import { Head, State } from "../components/ui";
import { PaperCards } from "../components/PaperCards";
import { roman, parsePaper, formatPaper } from "../components/sections";
import type { Section } from "../types";
import type { Exam, Question, Row, Page } from "../types";
import { useQuery } from "@tanstack/react-query";
import { ListChecks, FileText, SlidersHorizontal } from "lucide-react";
import "../editor.css";
import { WordImport } from "../components/WordImport";
function useClassOptions() {
  return useQuery({
    queryKey: ["class-options"],
    queryFn: async () => {
      const items: Row[] = [];
      let page = 1,
        total = 0;
      do {
        const data = await get<Page<Row>>("/classes?limit=100&page=" + page++);
        items.push(...data.items);
        total = data.total;
        if (!data.items.length) break;
      } while (items.length < total);
      return items;
    },
  });
}
const blank = (): Question => ({
  text: "",
  type: "single",
  options: ["", "", "", ""],
  correct: [0],
  points: 1,
  explanation: "",
});
const names = {
  allowGuest: "Cho phép khách",
  shuffleQuestions: "Xáo trộn câu hỏi",
  shuffleAnswers: "Xáo trộn đáp án",
};
export function Editor() {
  const { id } = useParams(),
    q = useData<Exam>("/exams/" + id, !!id);
  if (id && !q.data) return <State loading={q.isLoading} error={q.error} />;
  if (q.data?.legacy)
    return (
      <section className="panel">
        Nội dung lịch sử chỉ có thể xem. Hãy tạo bộ câu hỏi mới để luyện tập.
      </section>
    );
  return <Form key={id || "new"} exam={q.data} />;
}
function Form({ exam: e }: { exam?: Exam }) {
  const classes = useClassOptions(),
    nav = useNavigate(),
    [classIds, selectClasses] = useState<string[]>(e?.classIds || []),
    [type, setType] = useState(e?.examType || "class"),
    [questions, set] = useState<Question[]>(e?.questions || [blank()]),
    [sections, setSections] = useState<Section[]>(e?.sections ?? []),
    [allowGuest, allow] = useState(
      e?.examType === "public" ? e.settings.allowGuest : true,
    ),
    [mixQ, mixQuestions] = useState(e?.settings.shuffleQuestions ?? !e),
    [mixA, mixAnswers] = useState(e?.settings.shuffleAnswers ?? !e),
    [busy, wait] = useState(false);
  const [title, setTitle] = useState(e?.title ?? ""),
    [direct, setDirect] = useState(e?.settings.scoring === "direct");
  const [weightedMax, setWeightedMax] = useState(String(e?.maxScore ?? 10));
  const [wordWarnings, setWordWarnings] = useState<string[]>([]);
  const total = Number(
    questions.reduce((sum, q) => sum + q.points, 0).toFixed(6),
  );
  const [preset, setPreset] = useState(false);
  const [step, go] = useState(0),
    [term, search] = useState(""),
    [room, filterRoom] = useState(""),
    [focus, choose] = useState<number | null>(null),
    [tab, show] = useState("cards"),
    [jump, to] = useState(1);
  const [source, write] = useState(() =>
      e ? formatPaper(e.questions, e.sections ?? []) : "",
    ),
    [problem, report] = useState("");
  const [dirty, mark] = useState(false),
    allowExit = useRef(false),
    gutter = useRef<HTMLPreElement>(null);
  const [version] = useState(e?.updatedAt);
  const draft = useAuthorDraft(
    e?._id ?? "new",
    version,
    {
      questions,
      sections,
      title,
      classIds,
      type,
      direct,
      allowGuest,
      mixQ,
      mixA,
      weightedMax,
      source,
      problem,
      step,
    },
    (v) => {
      set(v.questions);
      setSections(v.sections);
      setTitle(v.title);
      selectClasses(v.classIds);
      setType(v.type);
      setDirect(v.direct);
      allow(v.allowGuest);
      mixQuestions(v.mixQ);
      mixAnswers(v.mixA);
      setWeightedMax(v.weightedMax);

      write(v.source);
      report(v.problem);
      go(v.step);
      mark(true);
      draft.changed();
      choose(null);
    },
    dirty,
    busy,
  );
  const blocker = useBlocker(() => dirty && !allowExit.current);
  useEffect(() => {
    if (blocker.state === "blocked") {
      if (window.confirm("Rời trang và bỏ thay đổi chưa lưu?"))
        blocker.proceed();
      else blocker.reset();
    }
  }, [blocker]);
  useEffect(() => {
    const warn = (ev: BeforeUnloadEvent) => {
      if (dirty && !allowExit.current) {
        ev.preventDefault();
        ev.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  function changeCards(next: Question[], parts: Section[]) {
    set(next);
    setSections(parts);
    write(formatPaper(next, parts));
    report("");
    mark(true);
    draft.changed();
  }
  function changeSource(value: string) {
    choose(null);
    write(value);
    mark(true);
    draft.changed();
    try {
      const result = parsePaper(value);
      // Recover identities when the text editor re-parses or reorders existing items.
      const remaining = new Set(questions);
      const matched = result.questions.map((q) => {
        const old = questions.find(
          (item) =>
            remaining.has(item) && item.text === q.text && item.type === q.type,
        );
        if (old) remaining.delete(old);
        return old;
      });
      set(
        result.questions.map((q, i) => {
          const old =
            matched[i] ??
            (questions.length === result.questions.length &&
            remaining.has(questions[i])
              ? questions[i]
              : undefined);
          if (!old) return q;
          const used = new Set<number>();
          const slots = q.options.map((o) => {
            const j = old.options.findIndex(
              (value, k) => value === o && !used.has(k),
            );
            if (j >= 0) used.add(j);
            return j;
          });
          // Preserve an edited option's ID only if it wasn't moved elsewhere.
          const optionIds =
            old.optionIds &&
            slots.map((j, k) => {
              if (
                j < 0 &&
                old.options.length === q.options.length &&
                !used.has(k)
              )
                j = k;
              return old.optionIds?.[j] ?? "";
            });
          return {
            ...q,
            questionId: old.questionId,
            optionIds,
            shuffleStatements:
              q.type === "boolean" ? old.shuffleStatements : undefined,
          };
        }),
      );
      setSections(result.sections);
      report("");
    } catch (error) {
      report((error as Error).message);
    }
  }
  function advance() {
    if (step === 0) {
      try {
        parsePaper(formatPaper(questions, sections));
      } catch (error) {
        reportCard((error as Error).message);
        return;
      }
    }
    reportCard("");
    go(step + 1);
    window.scrollTo(0, 0);
  }
  const [cardError, reportCard] = useState("");
  return (
    <div className="editor">
      <Head
        eyebrow="TRÌNH SOẠN CÂU HỎI"
        title={e ? "Chỉnh sửa bộ câu hỏi" : "Tạo bộ câu hỏi"}
      >
        <button onClick={() => nav(e ? "/app/exams/" + e._id : "/app/exams")}>
          Hủy
        </button>
      </Head>
      <div className="actions draft-status">
        <small role="status">{draft.status}</small>
        {draft.offer && (
          <>
            <small>
              Có bản nháp trên máy chủ. Chọn khôi phục hoặc xóa để tiếp tục tự
              lưu.
            </small>
            <button onClick={draft.recover}>Khôi phục bản tự lưu</button>
            <button onClick={draft.discard}>Xóa bản tự lưu</button>
          </>
        )}
        {/^(Không tải|Chưa tự)/.test(draft.status) && (
          <button onClick={draft.retry}>Thử lại</button>
        )}
      </div>
      <ol className="editor-steps">
        {["Soạn câu hỏi", "Thông tin chung", "Giao bài"].map((t, i) => {
          const Icon = [ListChecks, FileText, SlidersHorizontal][i];
          return (
            <li key={t} aria-current={step === i ? "step" : undefined}>
              <Icon size={18} />
              <span aria-hidden>{step > i ? "✓" : i + 1}</span>
              {t}
            </li>
          );
        })}
      </ol>
      <form
        ref={draft.form}
        noValidate
        onChange={(ev) => {
          if (
            ev.target instanceof HTMLElement &&
            ev.target.hasAttribute("name")
          ) {
            mark(true);
            draft.changed();
          }
        }}
        onSubmit={async (ev) => {
          ev.preventDefault();
          if (step < 2) {
            if (step === 1) {
              const title = ev.currentTarget.elements.namedItem(
                "title",
              ) as HTMLInputElement;
              title.value = title.value.trim();
              if (!ev.currentTarget.reportValidity()) return;
            }
            if (!problem) advance();
            return;
          }
          if (!ev.currentTarget.reportValidity()) return;
          if (type === "class" && !classIds.length) {
            document.querySelector<HTMLInputElement>(".rooms input")?.focus();
            return;
          }

          wait(true);
          const form = ev.currentTarget,
            f = new FormData(form),
            str = (k: string) =>
              (form.elements.namedItem(k) as HTMLInputElement)?.value || "",
            num = (k: string) => Number(str(k));
          const body = {
            title: str("title"),
            gradeLevel: str("gradeLevel"),
            subject: str("subject"),
            purpose: str("purpose"),
            description: str("description"),
            instructions: str("instructions"),
            examType: type,
            classIds: type === "class" ? f.getAll("classes") : [],
            maxScore: direct ? total : num("maxScore"),
            passScore: num("passScore"),
            settings: {
              allowGuest: type === "public" && allowGuest,
              scoring: direct ? "direct" : "weighted",
              shuffleQuestions: mixQ,
              shuffleAnswers: mixA,
              sectionOrder: str("sectionOrder"),
              hideSections: f.has("hideSections"),
              restartNumbers: f.has("restartNumbers"),
              shareRanking: f.has("shareRanking"),
            },
            sections,
            questions,
          };
          await task(async () => {
            const r = await (e
              ? api.patch("/exams/" + e._id, body, {
                  headers: { "X-Exam-Version": version },
                })
              : api.post("/exams", body, {
                  params: {
                    folder:
                      new URLSearchParams(location.search).get("folder") ||
                      undefined,
                  },
                }));
            await draft
              .finish()
              .catch(() =>
                window.alert("Đề đã lưu. Không thể xóa bản tự lưu cũ."),
              );
            allowExit.current = true;
            nav("/app/exams/" + r.data._id);
          }, "Đã lưu bộ câu hỏi");
          wait(false);
        }}
      >
        <div hidden={step !== 0}>
          <div className="editor-tools">
            <WordImport
              existing={
                !!e ||
                !!source.trim() ||
                questions.some(
                  (q) => q.text.trim() || q.options.some((o) => o.trim()),
                )
              }
              problem={problem}
              currentCount={questions.length}
              apply={(p, items, parts, append) => {
                const group = (qs: Question[], ss: Section[], name: string) =>
                  ss.length
                    ? ss
                    : [{ title: name, count: qs.length, group: "" }];
                const previous = append ? questions : [];
                const blocks =
                  previous.length && (sections.length || parts.length)
                    ? [
                        ...group(previous, sections, "Nội dung hiện tại"),
                        ...group(items, parts, "Nội dung nhập"),
                      ]
                    : parts;
                changeCards([...previous, ...items], blocks);
                choose(null);
                setWordWarnings(p.warnings);
                reportCard("");
                show("cards");
                if (!append) {
                  setTitle((v) => v || p.title?.slice(0, 200) || "");
                  for (const key of [
                    "subject",
                    "gradeLevel",
                    "instructions",
                  ] as const) {
                    const field = draft.form.current?.elements.namedItem(
                      key,
                    ) as HTMLInputElement | null;
                    if (field && p[key] && !field.value) field.value = p[key];
                  }
                  const restart = draft.form.current?.elements.namedItem(
                    "restartNumbers",
                  ) as HTMLInputElement | null;
                  if (restart && p.parts.length > 1)
                    restart.checked = p.items.some(
                      (item, i) =>
                        i > 0 &&
                        item.part !== p.items[i - 1].part &&
                        item.num === 1,
                    );
                }
              }}
            />
            <label>
              Đi đến câu
              <input
                type="number"
                disabled={step !== 0}
                min={1}
                max={questions.length}
                value={jump}
                onChange={(ev) => to(Number(ev.target.value))}
              />
            </label>
            <button
              type="button"
              disabled={jump < 1 || jump > questions.length}
              onClick={() => {
                choose(null);
                show("cards");
                requestAnimationFrame(() =>
                  document
                    .getElementById("edit-q-" + (jump - 1))
                    ?.scrollIntoView({ block: "center" }),
                );
              }}
            >
              Đến
            </button>
            <div className="editor-tabs">
              {[
                ["cards", "Câu hỏi"],
                ["source", "Văn bản"],
              ].map(([k, t]) => (
                <button
                  type="button"
                  key={k}
                  aria-pressed={tab === k}
                  onClick={() => show(k)}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>
          {wordWarnings.length > 0 && (
            <ul role="status">
              {wordWarnings.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          )}
          {(problem || cardError) && <p role="alert">{problem || cardError}</p>}
          <div className="builder-layout">
            <nav className="outline-panel" aria-label="Mục lục câu hỏi">
              <input
                type="search"
                aria-label="Tìm câu hỏi"
                placeholder="Tìm câu hỏi…"
                value={term}
                onChange={(ev) => search(ev.target.value)}
              />
              <button
                type="button"
                aria-pressed={focus === null}
                onClick={() => choose(null)}
              >
                Tất cả · {questions.length} câu
              </button>
              {questions.map(
                (q, i) =>
                  q.text.toLowerCase().includes(term.toLowerCase()) && (
                    <button
                      key={i}
                      type="button"
                      aria-pressed={focus === i}
                      onClick={() => {
                        choose(i);
                        show("cards");
                        to(i + 1);
                        requestAnimationFrame(() =>
                          document
                            .getElementById("edit-q-" + i)
                            ?.scrollIntoView({ block: "start" }),
                        );
                      }}
                    >
                      Câu {i + 1} · {q.points} đ
                      <small>{q.text.slice(0, 48) || "Chưa có nội dung"}</small>
                    </button>
                  ),
              )}
            </nav>
            <div className="editor-columns" data-tab={tab}>
              {focus !== null && focus < questions.length && (
                <style>
                  {".editor-cards .question-edit:not(#edit-q-" +
                    focus +
                    "){display:none}"}
                </style>
              )}
              <fieldset
                className="editor-cards"
                disabled={!!problem || step !== 0}
              >
                <PaperCards
                  questions={questions}
                  sections={sections}
                  blank={blank}
                  change={(q, parts) => {
                    if (q.length !== questions.length) choose(null);
                    changeCards(q, parts);
                    reportCard("");
                  }}
                />
              </fieldset>
              <section className="panel editor-source">
                <h2>Văn bản bộ câu hỏi</h2>
                <small role="status">
                  {problem
                    ? "Chưa đồng bộ do lỗi cú pháp"
                    : questions.length +
                      " câu · " +
                      sections.length +
                      " phần · " +
                      total +
                      " điểm gốc"}
                </small>
                <p id="source-help">
                  Mỗi lựa chọn một dòng. Đặt * trước đáp án đúng. Bắt đầu phần
                  mới bằng “Phần I. Trắc nghiệm”. Với Đúng/Sai, nhập a) đến d)
                  và kết thúc từng ý bằng [Đúng] hoặc [Sai]. Với câu ngắn, nhập
                  “Đáp án: 1/2 | một nửa”.
                </p>
                <div className="editor-code">
                  <pre aria-hidden ref={gutter}>
                    {source
                      .split("\n")
                      .map((_, i) => i + 1)
                      .join("\n")}
                  </pre>
                  <textarea
                    aria-label="Văn bản bộ câu hỏi"
                    aria-describedby="source-help"
                    aria-invalid={!!problem}
                    wrap="off"
                    spellCheck={false}
                    placeholder={
                      "Câu 1. Nội dung câu hỏi\n*A. Đáp án đúng\nB. Lựa chọn khác"
                    }
                    value={source}
                    onChange={(ev) => changeSource(ev.target.value)}
                    onBlur={() => {
                      if (!problem && sections.length) {
                        let n = 0;
                        write(
                          source.replace(
                            /^([ \t]*Phần\s+)[IVXLCDM]+(?=[.:)])/gimu,
                            (_, prefix: string) => prefix + roman(++n),
                          ),
                        );
                      }
                    }}
                    onScroll={(ev) => {
                      if (gutter.current)
                        gutter.current.scrollTop = ev.currentTarget.scrollTop;
                    }}
                  />
                </div>
              </section>
            </div>
          </div>
        </div>
        <fieldset className="panel" hidden={step !== 1} disabled={step !== 1}>
          <h2>Thông tin chung</h2>
          <label>
            Tên bộ câu hỏi
            <input
              placeholder="Ví dụ, Phân số và số thập phân"
              name="title"
              required
              maxLength={200}
              value={title}
              onChange={(ev) => setTitle(ev.target.value)}
            />
          </label>
          <div className="fields">
            <label>
              Khối học
              <select name="gradeLevel" defaultValue={e?.gradeLevel || ""}>
                <option value="">Chọn khối</option>
                {[
                  ...Array.from({ length: 12 }, (_, i) => String(i + 1)),
                  "Khác",
                ].map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
            </label>
            <label>
              Môn học
              <input
                name="subject"
                list="subjects"
                maxLength={120}
                defaultValue={e?.subject}
              />
            </label>
          </div>
          <datalist id="subjects">
            {["Toán", "Ngữ văn", "Tiếng Anh", "Tin học", "Lịch sử"].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </datalist>
          <label>
            Mục đích
            <input
              name="purpose"
              list="purposes"
              maxLength={200}
              defaultValue={e?.purpose}
            />
          </label>
          <datalist id="purposes">
            {["Củng cố kiến thức", "Ôn tập", "Vận dụng"].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </datalist>
          <label>
            Mô tả
            <textarea
              name="description"
              maxLength={3000}
              defaultValue={e?.description}
            />
          </label>
          <label>
            Hướng dẫn luyện tập
            <textarea
              name="instructions"
              maxLength={5000}
              defaultValue={e?.instructions}
            />
          </label>
        </fieldset>
        <fieldset
          className="editor-config"
          hidden={step !== 2}
          disabled={step !== 2}
        >
          <nav className="settings-map">
            {["Quyền tham gia", "Điểm", "Xáo trộn", "Xếp hạng"].map(
              (label, i) => (
                <button
                  key={label}
                  type="button"
                  onClick={() =>
                    document
                      .querySelectorAll(".editor-config > section")
                      [i]?.scrollIntoView({ block: "start" })
                  }
                >
                  {label}
                </button>
              ),
            )}
          </nav>
          <section className="panel">
            <h2>Luyện tập theo nhịp riêng</h2>
            <p>
              Người học nhận phản hồi sau mỗi câu. Điểm chỉ tính lần trả lời đầu
              tiên. Câu sai và câu bỏ qua có thể ôn lại sau khi hoàn thành.
            </p>
          </section>
          <section className="panel">
            <h2>Quyền tham gia</h2>{" "}
            <p>
              Bộ câu hỏi theo lớp dành cho thành viên đã đăng nhập. Bộ câu hỏi
              công khai cho phép tham gia qua liên kết hoặc mã luyện tập.
            </p>
            <label>
              Ai được phép làm?
              <select
                value={type}
                onChange={(ev) => {
                  setType(ev.target.value as Exam["examType"]);
                  mark(true);
                  draft.changed();
                }}
              >
                <option value="class">Theo lớp</option>
                <option value="public">Tất cả mọi người</option>
              </select>
            </label>
            {type === "class" && (
              <fieldset className="rooms">
                <legend>Lớp được giao · {classIds.length} đã chọn</legend>
                <input
                  type="search"
                  placeholder="Tìm lớp…"
                  aria-label="Tìm lớp được giao"
                  value={room}
                  onChange={(ev) => filterRoom(ev.target.value)}
                />
                {classes.data
                  ?.filter((c) => c.status === "active")
                  .map((c) => (
                    <label
                      className="check"
                      key={c._id}
                      hidden={
                        !classIds.includes(c._id) &&
                        !c.name?.toLowerCase().includes(room.toLowerCase())
                      }
                    >
                      <input
                        type="checkbox"
                        name="classes"
                        value={c._id}
                        checked={classIds.includes(c._id)}
                        onChange={(ev) =>
                          selectClasses(
                            ev.target.checked
                              ? [...classIds, c._id]
                              : classIds.filter((x) => x !== c._id),
                          )
                        }
                      />
                      {c.name}
                    </label>
                  ))}
                {!classIds.length && (
                  <small>Chọn ít nhất một lớp đang hoạt động.</small>
                )}
              </fieldset>
            )}
            <State error={classes.error} />
            {type === "public" && (
              <label className="check">
                <input
                  type="checkbox"
                  name="allowGuest"
                  checked={allowGuest}
                  onChange={(event) => {
                    allow(event.target.checked);
                    mark(true);
                    draft.changed();
                  }}
                />
                {names.allowGuest}
              </label>
            )}
          </section>
          <section className="panel">
            <h2>Chia điểm</h2>
            <p>
              Tổng điểm gốc ·{" "}
              {Number(
                questions.reduce((sum, q) => sum + q.points, 0).toFixed(4),
              )}
            </p>
            <label className="check">
              <input
                name="direct"
                type="checkbox"
                checked={direct}
                onChange={(ev) => setDirect(ev.target.checked)}
              />
              Cộng điểm trực tiếp từng câu
            </label>
            <p>
              {direct
                ? "Tổng điểm của đề: " + total
                : "Quy đổi tổng trọng số sang điểm tối đa."}
            </p>
            <button
              type="button"
              onClick={() => {
                if (
                  !window.confirm(
                    "Ghi đè điểm từng câu? Trả lời ngắn 0,5 đ · Đúng/Sai 1 đ theo thang THPT · Các câu còn lại 0,25 đ.",
                  )
                )
                  return;
                setDirect(true);
                setPreset(true);
                changeCards(
                  questions.map((q) => ({
                    ...q,
                    points:
                      q.type === "short"
                        ? 0.5
                        : q.type === "boolean"
                          ? 1
                          : 0.25,
                    scale:
                      q.type === "boolean" ? [0, 0.1, 0.25, 0.5, 1] : undefined,
                  })),
                  sections,
                );
              }}
            >
              Áp dụng preset THPT
            </button>
            {preset &&
              questions.filter((q) => q.type === "short").length !== 6 && (
                <p role="status">
                  Preset THPT dùng 6 câu trả lời ngắn. Đề hiện có{" "}
                  {questions.filter((q) => q.type === "short").length} câu.
                </p>
              )}
            <details>
              <summary>Điểm từng phần và từng câu</summary>
              {(sections.length
                ? sections
                : [{ title: "Toàn đề", count: questions.length }]
              ).map((s, i) => {
                const start = sections
                  .slice(0, i)
                  .reduce((n, p) => n + p.count, 0);
                return (
                  <div key={i}>
                    <h3>{s.title}</h3>
                    <label>
                      Tổng điểm phần (chia đều)
                      <input
                        type="number"
                        step=".01"
                        min={s.count / 100}
                        max={s.count * 1000}
                        placeholder={String(
                          Number(
                            questions
                              .slice(start, start + s.count)
                              .reduce((n, q) => n + q.points, 0)
                              .toFixed(6),
                          ),
                        )}
                        onBlur={(ev) => {
                          const field = ev.currentTarget;
                          if (!field.value || !field.reportValidity()) return;
                          const cents = Math.round(Number(field.value) * 100),
                            base = Math.floor(cents / s.count),
                            extra = cents % s.count;
                          setDirect(true);
                          changeCards(
                            questions.map((q, j) =>
                              j >= start && j < start + s.count
                                ? {
                                    ...q,
                                    points:
                                      (base + Number(j - start < extra)) / 100,
                                  }
                                : q,
                            ),
                            sections,
                          );
                          field.value = "";
                        }}
                      />
                    </label>
                    {questions.slice(start, start + s.count).map((q, j) => (
                      <label key={j}>
                        Câu {start + j + 1}
                        <input
                          type="number"
                          step="any"
                          min=".01"
                          value={q.points}
                          onChange={(ev) => {
                            setDirect(true);
                            changeCards(
                              questions.map((v, k) =>
                                k === start + j
                                  ? { ...v, points: Number(ev.target.value) }
                                  : v,
                              ),
                              sections,
                            );
                          }}
                        />
                      </label>
                    ))}
                  </div>
                );
              })}
            </details>
            <div className="fields">
              <label>
                Điểm tối đa
                <input
                  type="number"
                  name="maxScore"
                  disabled={direct}
                  min=".01"
                  max="10000"
                  step="any"
                  required
                  value={direct ? total : weightedMax}
                  onChange={(ev) => setWeightedMax(ev.target.value)}
                />
              </label>
              <label>
                Điểm đạt
                <input
                  type="number"
                  name="passScore"
                  min="0"
                  max={direct ? total : undefined}
                  step="any"
                  required
                  defaultValue={e?.passScore ?? (direct ? 0 : 5)}
                />
              </label>
            </div>
          </section>
          <section className="panel">
            <h2>Đảo câu hỏi và đáp án</h2>
            <p>
              Thứ tự được giữ trong cả phiên. Đảo theo bộ chỉ đổi vị trí các
              phần cùng bộ. Đánh số lại giúp mỗi phần có dãy số câu riêng.
            </p>
            <label className="check">
              <input
                type="checkbox"
                name="shuffleBoth"
                checked={mixQ && mixA}
                onChange={(ev) => {
                  mixQuestions(ev.target.checked);
                  mixAnswers(ev.target.checked);
                }}
              />
              Đảo cả câu hỏi và đáp án
            </label>
            <label className="check">
              <input
                name="shuffleQuestions"
                type="checkbox"
                checked={mixQ}
                onChange={(ev) => mixQuestions(ev.target.checked)}
              />
              Đảo câu trong từng phần
            </label>
            <label className="check">
              <input
                name="shuffleAnswers"
                type="checkbox"
                checked={mixA}
                onChange={(ev) => mixAnswers(ev.target.checked)}
              />
              Đảo đáp án
            </label>
            <label>
              Thứ tự phần
              <select
                name="sectionOrder"
                defaultValue={e?.settings.sectionOrder ?? "fixed"}
              >
                <option value="fixed">Không đảo</option>
                <option value="all">Đảo tất cả các phần</option>
                <option value="group">Đảo theo bộ</option>
              </select>
            </label>
            <label className="check">
              <input
                type="checkbox"
                name="hideSections"
                defaultChecked={e?.settings.hideSections}
              />
              Ẩn tiêu đề phần
            </label>
            <label className="check">
              <input
                type="checkbox"
                name="restartNumbers"
                defaultChecked={e?.settings.restartNumbers}
              />
              Mỗi phần bắt đầu từ câu 1
            </label>
          </section>
          <section className="panel">
            <h2>Bảng xếp hạng</h2>
            <p>
              Mỗi người có một vị trí theo điểm cao nhất. Nếu bằng điểm, phiên
              ngắn hơn được ưu tiên.
            </p>
            <label className="check">
              <input
                type="checkbox"
                name="shareRanking"
                defaultChecked={e?.settings.shareRanking}
              />
              Chia sẻ bảng xếp hạng với người đã hoàn thành
            </label>
          </section>
        </fieldset>
        <div className="actions editor-bottom">
          {step > 0 && (
            <button type="button" onClick={() => go(step - 1)}>
              Quay lại
            </button>
          )}
          <button className="primary" disabled={busy || !!problem}>
            {step < 2 ? "Tiếp tục" : e ? "Lưu thay đổi" : "Lưu bản nháp"}
          </button>
        </div>
      </form>
    </div>
  );
}
