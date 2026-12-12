import { ContentTools } from "./RichText";
import { QuestionCards } from "./QuestionCards";
import { blocksFor, roman } from "./sections";
import type { Question, Section } from "../types";
export function PaperCards({
  questions,
  sections,
  change,
  blank,
}: {
  questions: Question[];
  sections: Section[];
  change: (q: Question[], s: Section[]) => void;
  blank: () => Question;
}) {
  const blocks = blocksFor(questions, sections);
  function commit(next: typeof blocks) {
    change(
      next.flatMap((s) => s.items),
      next.map((s) => ({
        title: s.title,
        material:s.material,group: s.group,
        count: s.items.length,
      })),
    );
  }
  function addPart() {
    if (!blocks.length) {
      change(questions, [
        { title: "Trắc nghiệm", count: questions.length, group: "" },
      ]);
      return;
    }
    commit([...blocks, { title: "Phần mới", group: "", count: 0, items: [] }]);
  }
  return (
    <>
      <button type="button" onClick={addPart} disabled={blocks.length >= 200}>
        Thêm phần
      </button>
      {!blocks.length ? (
        <>
          <QuestionCards questions={questions} set={(q) => change(q, [])} />
          <button
            type="button"
            disabled={questions.length >= 200}
            onClick={() => change([...questions, blank()], [])}
          >
            Thêm câu hỏi
          </button>
        </>
      ) : (
        blocks.map((s, i) => {
          const offset = blocks
            .slice(0, i)
            .reduce((n, b) => n + b.items.length, 0);
          function shift(d: number) {
            const next = [...blocks];
            [next[i], next[i + d]] = [next[i + d], next[i]];
            commit(next);
          }
          return (
            <section key={i} className="paper-part">
              <header className="panel">
                <h2>Phần {roman(i + 1)}</h2>
                <label>
                  Tên phần
                  <input
                    value={s.title}
                    maxLength={200}
                    onChange={(e) =>
                      commit(
                        blocks.map((b, j) =>
                          i === j ? { ...b, title: e.target.value } : b,
                        ),
                      )
                    }
                  />
                </label>
                <label>
                  Bộ đảo
                  <input
                    value={s.group}
                    maxLength={80}
                    onChange={(e) =>
                      commit(
                        blocks.map((b, j) =>
                          i === j ? { ...b, group: e.target.value } : b,
                        ),
                      )
                    }
                  />
                </label>
                <label>Tư liệu chung<textarea value={s.material??""} onChange={e=>commit(blocks.map((b,j)=>i===j?{...b,material:e.target.value}:b))}/></label>
                <ContentTools value={s.material??""} set={material=>commit(blocks.map((b,j)=>i===j?{...b,material}:b))}/>
                <div className="actions">
                  <button type="button" disabled={!i} onClick={() => shift(-1)}>
                    Đưa phần lên
                  </button>
                  <button
                    type="button"
                    disabled={i === blocks.length - 1}
                    onClick={() => shift(1)}
                  >
                    Đưa phần xuống
                  </button>
                  <button
                    type="button"
                    disabled={!!s.items.length && blocks.length > 1}
                    onClick={() =>
                      blocks.length === 1
                        ? change(questions, [])
                        : commit(blocks.filter((_, j) => j !== i))
                    }
                  >
                    Bỏ phần
                  </button>
                </div>
              </header>
              <QuestionCards
                offset={offset}
                questions={s.items}
                set={(items) =>
                  commit(blocks.map((b, j) => (j === i ? { ...b, items } : b)))
                }
                transfer={(n) => (
                  <label>
                    Chuyển tới phần
                    <select
                      value={i}
                      onChange={(ev) => {
                        const target = Number(ev.target.value);
                        commit(
                          blocks.map((b, j) => ({
                            ...b,
                            items:
                              j === i
                                ? b.items.filter((_, k) => k !== n)
                                : j === target
                                  ? [...b.items, s.items[n]]
                                  : b.items,
                          })),
                        );
                      }}
                    >
                      {blocks.map((b, j) => (
                        <option key={j} value={j}>
                          {roman(j + 1)}. {b.title}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              />
              <button
                type="button"
                disabled={questions.length >= 200}
                onClick={() =>
                  commit(
                    blocks.map((b, j) =>
                      j === i ? { ...b, items: [...b.items, blank()] } : b,
                    ),
                  )
                }
              >
                Thêm câu hỏi vào phần {roman(i + 1)}
              </button>
            </section>
          );
        })
      )}
    </>
  );
}
