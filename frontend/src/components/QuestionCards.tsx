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
                    structuredClone(q),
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
          <label>
            Nội dung
            <textarea
              value={q.text}
              required
              onChange={(ev) => update(i, { text: ev.target.value })}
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
                    options:ev.target.value==="short"?[]:ev.target.value==="boolean"?Array.from({length:4},(_,n)=>q.options[n]??""):q.options.length?q.options:["",""],
                    accepted:ev.target.value==="short"?[""]:undefined,
                    points:ev.target.value==="short"?.5:q.points,
                    scale:undefined, correct:ev.target.value==="short"?[]:q.correct.slice(0,1),
                  })
                }
              >
                <option value="single">Một đáp án</option>
                <option value="boolean">Đúng/Sai</option><option value="short">Trả lời ngắn</option><option value="multiple">Nhiều đáp án</option>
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
          {q.type==="boolean" && <details><summary>Thang điểm Đúng/Sai</summary><p>Tỷ lệ điểm của câu theo số ý đúng. Mức 0 ý là 0%, mức 4 ý là 100%.</p>
          <div className="fields">{[1,2,3].map(k=><label key={k}>Đúng {k} ý (%)<input type="number" min="0" max="100" step="any" value={Number(((q.scale??[0,.1,.25,.5,1])[k]*100).toFixed(6))} onChange={ev=>{const scale=[...(q.scale??[0,.1,.25,.5,1])];scale[k]=Number(ev.target.value)/100;update(i,{scale})}}/></label>)}</div></details>}
          {q.type==="short"?<label>Đáp án được chấp nhận (phân cách bằng |)<input value={q.accepted?.join("|")??""} onChange={ev=>update(i,{accepted:ev.target.value.split("|")})}/></label>:<small>{q.type==="boolean"?"Đánh dấu các ý đúng. Các ý còn lại là sai.":"Chọn đáp án đúng"}</small>}
          {q.options.map((o, n) => (
            <div className="optionedit" key={n}>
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
              <span aria-hidden className="answer-letter">
                {String.fromCharCode(65 + n)}
              </span>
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
              <button
                type="button"
                disabled={q.type==="boolean" || q.options.length <= 2}
                onClick={() =>
                  update(i, {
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
            disabled={q.type==="short" || q.type==="boolean" || q.options.length >= 12}
            onClick={() => update(i, { options: [...q.options, ""] })}
          >
            Thêm đáp án
          </button>
          <label>
            Giải thích
            <textarea
              value={q.explanation}
              onChange={(ev) => update(i, { explanation: ev.target.value })}
            />
          </label>
        </section>
      ))}
    </>
  );
}
