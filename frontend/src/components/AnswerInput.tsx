import { toast } from "../services/api";
import { RichText, ContentTools } from "../components/RichText";
import { Check } from "lucide-react";
import type { Run, Answer } from "../types";
type Item = Run["questions"][number];
export function complete(q: Item, a: Answer) {
  return q.type === "boolean"
    ? a.length === 4
    : typeof a === "string"
      ? !!a.trim()
      : !!a.length;
}
export function AnswerInput({
  q,
  answer,
  disabled,
  onChange,
  n,
}: {
  q: Item;
  answer: Answer;
  disabled: boolean;
  onChange: (a: Answer) => void;
  n: number;
}) {
  if (q.type === "essay") {
    const value = typeof answer === "string" ? answer : "";
    return (
      <fieldset disabled={disabled}>
        <p>
          <RichText value={q.instructions ?? ""} />
        </p>
        <label>
          Bài làm tự luận
          <textarea
            value={value}
            maxLength={q.limit}
            onChange={(e) => onChange(e.target.value)}
          />
        </label>
        <ContentTools
          value={value}
          set={(text) => {
            if (text.length <= (q.limit ?? 12000)) onChange(text);
            else toast("Nội dung vượt giới hạn ký tự", true);
          }}
          images={!!q.allowImage}
          questionIndex={n}
        />
      </fieldset>
    );
  }
  if (q.type === "short")
    return (
      <label>
        Trả lời ngắn
        <input
          maxLength={160}
          disabled={disabled}
          value={typeof answer === "string" ? answer : ""}
          onChange={(e) => onChange(e.target.value)}
        />
      </label>
    );
  const values = Array.isArray(answer) ? answer : [];
  if (q.type === "boolean")
    return (
      <fieldset disabled={disabled}>
        <legend>Đánh giá đủ bốn ý</legend>
        {q.options.map((o, i) => (
          <div className="truth-row" key={i}>
            <strong>
              {String.fromCharCode(97 + i)}) <RichText value={o} />
            </strong>
            <div>
              {["Đúng", "Sai"].map((label, k) => {
                const code = 2 * i + 1 - k;
                return (
                  <button
                    type="button"
                    key={label}
                    aria-pressed={values.includes(code)}
                    onClick={() =>
                      onChange([
                        ...values.filter((v) => Math.floor(v / 2) !== i),
                        code,
                      ])
                    }
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </fieldset>
    );
  return (
    <fieldset>
      <legend>
        {q.type === "single" ? "Chọn một đáp án đúng" : "Chọn các đáp án đúng"}
      </legend>
      {q.options.map((o, i) => (
        <label key={i} className="exam-option">
          <input
            name={"answer-" + n}
            type={q.type === "single" ? "radio" : "checkbox"}
            checked={values.includes(i)}
            disabled={disabled}
            onChange={() =>
              onChange(
                q.type === "single"
                  ? [i]
                  : values.includes(i)
                    ? values.filter((v) => v !== i)
                    : [...values, i],
              )
            }
          />
          <span className="exam-letter" aria-hidden>
            {String.fromCharCode(65 + i)}
          </span>
          <span>
            <RichText value={o} />
          </span>
          <Check className="exam-check" aria-hidden size={17} />
        </label>
      ))}
    </fieldset>
  );
}
