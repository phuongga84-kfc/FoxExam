import { AuthorText, ContentTools } from "./RichText";
import type { Question } from "../types";
export function QuestionCards({
  offset = 0,
  transfer,
  questions,
  set,
}: {
  offset?: number;
  transfer?: (i: number) => import("react").ReactNode;
  questions: Question[];
  set: (q: Question[]) => void;
}) {
  function update(i: number, v: Partial<Question>) {
    set(questions.map((item, n) => (n === i ? { ...item, ...v } : item)));
  }
  function reorder(i: number, from: number, to: number) {
    const q = questions[i];
    if (to === from || to < 0 || to >= q.options.length) return;
    const order = q.options.map((_, k) => k);
    order.splice(to, 0, ...order.splice(from, 1));
    update(i, {
      optionIds: q.optionIds && order.map((k) => q.optionIds![k]),
      options: order.map((k) => q.options[k]),
      correct: q.correct.map((k) => order.indexOf(k)).sort((a, b) => a - b),
    });
  }
  function move(i: number, step: number) {
    const next = [...questions];
    [next[i], next[i + step]] = [next[i + step], next[i]];
    set(next);
  }
  return (
    <>
      {questions.map((q, i) => (
        <section
          className="panel question-edit"
          key={i}
          id={"edit-q-" + (offset + i)}
        >
          <div className="line">
            <h2>Câu {offset + i + 1}</h2>
            <div className="actions">
              <button type="button" disabled={!i} onClick={() => move(i, -1)}>
                Lên
              </button>
              <button
                type="button"
                disabled={i === questions.length - 1}
                onClick={() => move(i, 1)}
              >
                Xuống
              </button>
              <button
                type="button"
                disabled={questions.length >= 200}
                onClick={() =>
                  set([
                    ...questions.slice(0, i + 1),
                    {
                      ...structuredClone(q),
                      questionId: undefined,
                      optionIds: undefined,
                    },
                    ...questions.slice(i + 1),
                  ])
                }
              >
                Sao chép
              </button>
              <button
                type="button"
                className="danger"
                disabled={questions.length === 1}
                onClick={() => set(questions.filter((_, n) => n !== i))}
              >
                Xóa
              </button>
            </div>
          </div>
          {transfer?.(i)}
          <AuthorText
            label="Nội dung"
            required
            value={q.text}
            set={(text) => update(i, { text })}
          />
          <ContentTools value={q.text} set={(text) => update(i, { text })} />
          <label>
            Chủ đề
            <input
              value={q.topic ?? ""}
              onChange={(e) => update(i, { topic: e.target.value })}
            />
          </label>
          <div className="fields">
            <label>
              Loại câu
              <select
                value={q.type}
                onChange={(ev) =>
                  update(i, {
                    type: ev.target.value as Question["type"],
                    shuffleStatements: undefined,
                    optionIds:
                      ["single", "multiple"].includes(ev.target.value) &&
                      q.options.length
                        ? q.optionIds
                        : undefined,
                    essay:
                      ev.target.value === "essay"
                        ? {
                            instructions: "",
                            reference: "",
                            ai: false,
                            allowImage: false,
                            strictness: "tiêu chuẩn",
                            limit: 4000,
                            rubric: [{ name: "Nội dung", maxScore: q.points }],
                          }
                        : undefined,
                    options: ["short", "essay"].includes(ev.target.value)
                      ? []
                      : ev.target.value === "boolean"
                        ? Array.from(
                            { length: 4 },
                            (_, n) => q.options[n] ?? "",
                          )
                        : q.options.length
                          ? q.options
                          : ["", ""],
                    accepted: ev.target.value === "short" ? [""] : undefined,
                    points: ev.target.value === "short" ? 0.5 : q.points,
                    scale: undefined,
                    correct: ["short", "essay"].includes(ev.target.value)
                      ? []
                      : q.correct.slice(0, 1),
                  })
                }
              >
                <option value="essay">Tự luận</option>
                <option value="single">Một đáp án</option>
                <option value="boolean">Đúng/Sai</option>
                <option value="short">Trả lời ngắn</option>
                <option value="multiple">Nhiều đáp án</option>
              </select>
            </label>
            <label>
              Trọng số điểm
              <input
                type="number"
                min=".01"
                step="any"
                required
                value={q.points}
                onChange={(ev) =>
                  update(i, { points: Number(ev.target.value) })
                }
              />
            </label>
          </div>
          {q.type === "essay" && q.essay && (
            <EssaySettings
              value={q.essay}
              set={(essay) => update(i, { essay })}
            />
          )}
          {q.type === "boolean" && (
            <label className="check">
              <input
                type="checkbox"
                checked={!!q.shuffleStatements}
                onChange={(ev) =>
                  update(i, { shuffleStatements: ev.target.checked })
                }
              />
              Các mệnh đề độc lập, cho phép đảo khi bật đảo đáp án
            </label>
          )}
          {q.type === "boolean" && (
            <details>
              <summary>Thang điểm Đúng/Sai</summary>
              <p>
                Tỷ lệ điểm của câu theo số ý đúng. Mức 0 ý là 0%, mức 4 ý là
                100%.
              </p>
              <ContentTools
                value={q.text}
                set={(text) => update(i, { text })}
              />
              <label>
                Chủ đề
                <input
                  value={q.topic ?? ""}
                  onChange={(e) => update(i, { topic: e.target.value })}
                />
              </label>
              <div className="fields">
                {[1, 2, 3].map((k) => (
                  <label key={k}>
                    Đúng {k} ý (%)
                    <input
                      type="number"
                      min="0"
                      max="100"
                      step="any"
                      value={Number(
                        ((q.scale ?? [0, 0.1, 0.25, 0.5, 1])[k] * 100).toFixed(
                          6,
                        ),
                      )}
                      onChange={(ev) => {
                        const scale = [...(q.scale ?? [0, 0.1, 0.25, 0.5, 1])];
                        scale[k] = Number(ev.target.value) / 100;
                        update(i, { scale });
                      }}
                    />
                  </label>
                ))}
              </div>
            </details>
          )}
          {q.type === "short" ? (
            <label>
              Đáp án được chấp nhận (phân cách bằng |)
              <input
                value={q.accepted?.join("|") ?? ""}
                onChange={(ev) =>
                  update(i, { accepted: ev.target.value.split("|") })
                }
              />
            </label>
          ) : q.type === "essay" ? null : (
            <small>
              {q.type === "boolean"
                ? "Đánh dấu các ý đúng. Các ý còn lại là sai."
                : "Chọn đáp án đúng"}
            </small>
          )}
          {q.options.map((o, n) => (
            <div className="optionedit" key={n} data-answer={n}>
              <input
                aria-label={"Đúng " + (n + 1)}
                type={q.type === "single" ? "radio" : "checkbox"}
                name={"correct" + (offset + i)}
                checked={q.correct.includes(n)}
                onChange={() =>
                  update(i, {
                    correct:
                      q.type === "single"
                        ? [n]
                        : q.correct.includes(n)
                          ? q.correct.filter((x) => x !== n)
                          : [...q.correct, n],
                  })
                }
              />
              <button
                type="button"
                className="answer-letter"
                aria-label={"Di chuyển lựa chọn " + String.fromCharCode(65 + n)}
                title="Kéo hoặc dùng phím mũi tên lên, xuống"
                style={{ touchAction: "none", minWidth: 0, padding: 0 }}
                onPointerDown={(ev) => {
                  if (ev.button === 0) {
                    ev.preventDefault();
                    ev.currentTarget.setPointerCapture(ev.pointerId);
                  }
                }}
                onPointerUp={(ev) => {
                  const handle = ev.currentTarget;
                  if (!handle.hasPointerCapture(ev.pointerId)) return;
                  const target = document
                    .elementFromPoint(ev.clientX, ev.clientY)
                    ?.closest<HTMLElement>("[data-answer]");
                  if (
                    target &&
                    target.closest(".question-edit") ===
                      handle.closest(".question-edit")
                  )
                    reorder(i, n, Number(target.dataset.answer));
                }}
                onKeyDown={(ev) => {
                  if (ev.key !== "ArrowUp" && ev.key !== "ArrowDown") return;
                  ev.preventDefault();
                  const to = n + (ev.key === "ArrowUp" ? -1 : 1);
                  const root = ev.currentTarget.closest(".question-edit");
                  reorder(i, n, to);
                  root
                    ?.querySelectorAll<HTMLButtonElement>(".answer-letter")
                    [to]?.focus();
                }}
              >
                {String.fromCharCode(65 + n)}
              </button>
              <input
                required
                aria-label={"Đáp án " + (n + 1)}
                value={o}
                onChange={(ev) =>
                  update(i, {
                    options: q.options.map((x, j) =>
                      n === j ? ev.target.value : x,
                    ),
                  })
                }
              />
              <ContentTools
                value={o}
                set={(value) =>
                  update(i, {
                    options: q.options.map((old, j) => (j === n ? value : old)),
                  })
                }
              />
              <button
                type="button"
                disabled={q.type === "boolean" || q.options.length <= 2}
                onClick={() =>
                  update(i, {
                    optionIds: q.optionIds?.filter((_, j) => j !== n),
                    options: q.options.filter((_, j) => j !== n),
                    correct: q.correct
                      .filter((x) => x !== n)
                      .map((x) => (x > n ? x - 1 : x)),
                  })
                }
              >
                Xóa
              </button>
            </div>
          ))}
          <button
            type="button"
            disabled={
              q.type === "essay" ||
              q.type === "short" ||
              q.type === "boolean" ||
              q.options.length >= 12
            }
            onClick={() =>
              update(i, {
                options: [...q.options, ""],
                optionIds: q.optionIds && [...q.optionIds, ""],
              })
            }
          >
            Thêm đáp án
          </button>
          <AuthorText
            label="Giải thích"
            value={q.explanation}
            set={(explanation) => update(i, { explanation })}
          />
          <ContentTools
            value={q.explanation}
            set={(explanation) => update(i, { explanation })}
          />
        </section>
      ))}
    </>
  );
}

function EssaySettings({
  value,
  set,
}: {
  value: NonNullable<Question["essay"]>;
  set: (v: NonNullable<Question["essay"]>) => void;
}) {
  return (
    <fieldset>
      <legend>Cấu hình tự luận</legend>
      <label>
        Hướng dẫn trả lời
        <textarea
          value={value.instructions}
          onChange={(e) => set({ ...value, instructions: e.target.value })}
        />
      </label>
      <label>
        Đáp án tham khảo
        <textarea
          value={value.reference}
          onChange={(e) => set({ ...value, reference: e.target.value })}
        />
      </label>
      <small>Tổng điểm các tiêu chí phải bằng trọng số điểm của câu.</small>
      <label>
        Giới hạn ký tự
        <input
          type="number"
          min={1}
          max={12000}
          value={value.limit}
          onChange={(e) => set({ ...value, limit: Number(e.target.value) })}
        />
      </label>
      <label>
        <input
          type="checkbox"
          checked={!!value.allowImage}
          onChange={(e) => set({ ...value, allowImage: e.target.checked })}
        />
        Cho phép học sinh đính kèm ảnh
      </label>
      <small>Chọn người chấm cho cả đề ở bước Cấu hình đề.</small>
      <label>
        Mức độ nghiêm ngặt
        <select
          value={value.strictness}
          onChange={(e) =>
            set({
              ...value,
              strictness: e.target.value as typeof value.strictness,
            })
          }
        >
          {["linh hoạt", "tiêu chuẩn", "nghiêm ngặt"].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </label>
      {value.rubric.map((c, i) => (
        <div className="fields" key={i}>
          <label>
            Tiêu chí
            <input
              value={c.name}
              onChange={(e) =>
                set({
                  ...value,
                  rubric: value.rubric.map((x, j) =>
                    j === i ? { ...x, name: e.target.value } : x,
                  ),
                })
              }
            />
          </label>
          <label>
            Điểm tối đa
            <input
              type="number"
              min=".01"
              step="any"
              value={c.maxScore}
              onChange={(e) =>
                set({
                  ...value,
                  rubric: value.rubric.map((x, j) =>
                    j === i ? { ...x, maxScore: Number(e.target.value) } : x,
                  ),
                })
              }
            />
          </label>
          <button
            type="button"
            onClick={() =>
              set({ ...value, rubric: value.rubric.filter((_, j) => i !== j) })
            }
          >
            Xóa tiêu chí
          </button>
        </div>
      ))}
      <button
        type="button"
        onClick={() =>
          set({
            ...value,
            rubric: [...value.rubric, { name: "", maxScore: 1 }],
          })
        }
      >
        Thêm tiêu chí
      </button>
    </fieldset>
  );
}
