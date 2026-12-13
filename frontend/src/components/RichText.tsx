import katex from "katex";
import "katex/dist/katex.min.css";
import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { useParams } from "react-router-dom";
import { api, task } from "../services/api";

export const WordPreview = createContext("");
export const ImageAttemptContext = createContext<string | undefined>(undefined);
function ImagePreview({ id }: { id: string }) {
  const preview = useContext(WordPreview);
  const { id: routeId } = useParams() as { id?: string },
    attemptId = useContext(ImageAttemptContext) ?? routeId,
    [url, set] = useState(""),
    [error, fail] = useState(false),
    dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    let active = true,
      object = "";
    set("");
    fail(false);
    api
      .get(preview + "/images/" + id, {
        params: { attemptId },
        responseType: "blob",
      })
      .then((r) => {
        if (active) {
          object = URL.createObjectURL(r.data);
          set(object);
        }
      })
      .catch(() => {
        if (active) fail(true);
      });
    return () => {
      active = false;
      if (object) URL.revokeObjectURL(object);
    };
  }, [id, attemptId, preview]);
  if (!url)
    return <small>{error ? "Không tải được ảnh" : "Đang tải ảnh…"}</small>;
  return (
    <>
      <button
        className="image-preview"
        type="button"
        onClick={() => dialog.current?.showModal()}
      >
        <img src={url} alt="Hình minh họa · nhấn để phóng to" />
      </button>
      <dialog ref={dialog}>
        <img className="image-full" alt="Hình phóng to" src={url} />
        <button type="button" onClick={() => dialog.current?.close()}>
          Đóng
        </button>
      </dialog>
    </>
  );
}
const formats = {
  b: "strong",
  i: "em",
  u: "u",
  sup: "sup",
  sub: "sub",
} as const;
const assetPattern =
  /(\[\[ảnh:[a-f0-9-]{36}\]\]|\$\$[\s\S]+?\$\$|(?<!\\)\$(?!\s)[^\n$]+?(?<!\\)\$)/g;
const markPattern = new RegExp(
  "⟦((?:b|i|u|sup|sub)(?:[+](?:b|i|u|sup|sub))*):([^⟦⟧]+)⟧",
  "g",
);
function fillEditor(editor: HTMLElement, value: string) {
  const fragment = document.createDocumentFragment();
  value.split(assetPattern).forEach((text, index) => {
    if (index % 2) {
      const token = document.createElement("span");
      token.contentEditable = "false";
      token.dataset.token = text;
      if (text.startsWith("[[")) token.textContent = "▧ Hình ảnh";
      else {
        const length = text.startsWith("$$") ? 2 : 1;
        katex.render(text.slice(length, -length), token, {
          displayMode: length === 2,
          throwOnError: false,
          maxExpand: 500,
          maxSize: 15,
        });
      }
      fragment.append(token);
      return;
    }
    let cursor = 0;
    for (const match of text.matchAll(markPattern)) {
      fragment.append(text.slice(cursor, match.index));
      let node: Node = document.createTextNode(match[2]);
      for (const mark of match[1].split("+")) {
        const element = document.createElement(
          formats[mark as keyof typeof formats],
        );
        element.append(node);
        node = element;
      }
      fragment.append(node);
      cursor = match.index + match[0].length;
    }
    fragment.append(text.slice(cursor));
  });
  editor.replaceChildren(fragment);
}
function readEditor(editor: HTMLElement) {
  function read(node: Node, marks: string[] = []): string {
    if (node.nodeType === Node.TEXT_NODE) {
      const text = node.textContent ?? "";
      return marks.length && text
        ? text
            .split("\n")
            .map((line) =>
              line ? "⟦" + marks.join("+") + ":" + line + "⟧" : "",
            )
            .join("\n")
        : text;
    }
    if (!(node instanceof HTMLElement)) return "";
    if (node.dataset.token) return node.dataset.token;
    if (node.tagName === "BR") return "\n";
    const style = node.style,
      tag = node.tagName;
    const applied = [
      ...marks,
      ...(tag === "B" || tag === "STRONG" || style.fontWeight === "bold"
        ? ["b"]
        : []),
      ...(tag === "I" || tag === "EM" || style.fontStyle === "italic"
        ? ["i"]
        : []),
      ...(tag === "U" || style.textDecorationLine.includes("underline")
        ? ["u"]
        : []),
      ...(tag === "SUP" || style.verticalAlign === "super" ? ["sup"] : []),
      ...(tag === "SUB" || style.verticalAlign === "sub" ? ["sub"] : []),
    ];
    const content = [...node.childNodes]
      .map((child) => read(child, [...new Set(applied)]))
      .join("");
    if (tag === "LI") return "• " + content + "\n";
    if (node !== editor && ["DIV", "P", "UL", "OL"].includes(tag))
      return "\n" + content;
    return content;
  }
  return read(editor).replace(/\n$/, "");
}
function Styled({ text }: { text: string }) {
  return (
    <span style={{ whiteSpace: "pre-wrap" }}>
      {text
        .split(/(⟦(?:b|i|u|sup|sub)(?:[+](?:b|i|u|sup|sub))*:[^⟦⟧]+⟧)/g)
        .map((part, index) => {
          if (index % 2 === 0) return part;
          const colon = part.indexOf(":");
          const nested = part
            .slice(1, colon)
            .split("+")
            .reduce<import("react").ReactNode>(
              (child, mark) => {
                const Tag = formats[mark as keyof typeof formats];
                return <Tag>{child}</Tag>;
              },
              part.slice(colon + 1, -1),
            );
          return <span key={index}>{nested}</span>;
        })}
    </span>
  );
}
export function AuthorText({
  label,
  value,
  set,
  required = false,
}: {
  label: string;
  value: string;
  set: (value: string) => void;
  required?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const last = useRef<string | undefined>(undefined);
  const selection = useRef<Range | null>(null);
  useLayoutEffect(() => {
    if (value !== last.current) {
      fillEditor(ref.current!, value);
      last.current = value;
      selection.current = null;
    }
  }, [value]);
  function sync() {
    const next = readEditor(ref.current!);
    last.current = next;
    set(next);
  }
  function insert(key: string) {
    const editor = ref.current!;
    editor.focus();
    const selected = window.getSelection();
    if (
      selection.current &&
      editor.contains(selection.current.commonAncestorContainer)
    ) {
      selected?.removeAllRanges();
      selected?.addRange(selection.current);
    }
    const commands: Record<string, string> = {
      b: "bold",
      i: "italic",
      u: "underline",
      sup: "superscript",
      sub: "subscript",
      list: "insertUnorderedList",
    };
    document.execCommand("styleWithCSS", false, "false");
    document.execCommand(commands[key] ?? key);
    selection.current = null;
    sync();
  }
  return (
    <div className="author-text">
      <div className="actions" role="group" aria-label={"Định dạng " + label}>
        {Object.entries({
          b: ["B", "In đậm"],
          i: ["I", "In nghiêng"],
          u: ["U", "Gạch chân"],
          sup: ["x²", "Chỉ số trên"],
          sub: ["x₂", "Chỉ số dưới"],
          list: ["•", "Danh sách"],
          undo: ["↶", "Hoàn tác"],
          redo: ["↷", "Làm lại"],
        }).map(([k, [symbol, name]]) => (
          <button
            type="button"
            key={k}
            title={name}
            aria-label={
              (k === "sup" || k === "sub" ? symbol + " · " : "") +
              name +
              " · " +
              label
            }
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => insert(k)}
          >
            {symbol}
          </button>
        ))}
      </div>
      <span>{label}</span>
      <div
        className="author-edit"
        ref={ref}
        role="textbox"
        aria-label={label}
        aria-multiline="true"
        aria-required={required}
        contentEditable
        suppressContentEditableWarning
        onInput={sync}
        onBlur={() => {
          const range = window.getSelection();
          if (range?.rangeCount && ref.current?.contains(range.anchorNode))
            selection.current = range.getRangeAt(0).cloneRange();
        }}
        onPaste={(event) => {
          event.preventDefault();
          document.execCommand(
            "insertText",
            false,
            event.clipboardData.getData("text/plain"),
          );
          sync();
        }}
        onDrop={(event) => event.preventDefault()}
      />
    </div>
  );
}
export function RichText({ value }: { value: string }) {
  if (value.includes("⟪bảng⟫") && value.includes("⟪/bảng⟫")) {
    const pieces = value.split(/(⟪bảng⟫[\s\S]*?⟪\/bảng⟫)/g);
    if (pieces.length > 1)
      return (
        <>
          {pieces.map((piece, i) => {
            if (i % 2 === 0) return <RichText key={i} value={piece} />;
            const rows = piece
              .slice("⟪bảng⟫".length, -"⟪/bảng⟫".length)
              .split("⟪h⟫")
              .map((r) => r.split("⟪ô⟫").map((c) => c.split("⟪c⟫")));
            return (
              <span className="word-grid" key={i}>
                {rows.map((r, k) => (
                  <span key={k} style={{ display: "contents" }}>
                    {r.map(([span, merge, text], j) => {
                      if (merge === "continue") return null;
                      let height = 1;
                      if (merge === "restart")
                        while (rows[k + height]?.[j]?.[1] === "continue")
                          height++;
                      const col =
                        1 +
                        r
                          .slice(0, j)
                          .reduce((s, c) => s + (Number(c[0]) || 1), 0);
                      return (
                        <span
                          key={j}
                          style={{
                            gridColumn: col + " / span " + (Number(span) || 1),
                            gridRow: k + 1 + " / span " + height,
                          }}
                        >
                          <RichText value={text ?? ""} />
                        </span>
                      );
                    })}
                  </span>
                ))}
              </span>
            );
          })}
        </>
      );
  }
  const pieces = value.split(
    /(\[\[ảnh:[a-f0-9-]{36}\]\]|\$\$[\s\S]+?\$\$|(?<!\\)\$(?!\s)[^\n$]+?(?<!\\)\$)/g,
  );
  return (
    <>
      {pieces.map((s, i) => {
        if (i % 2 === 0) return <Styled key={i} text={s} />;
        if (s.startsWith("[["))
          return <ImagePreview key={i} id={s.slice("[[ảnh:".length, -2)} />;
        const block = s.startsWith("$$"),
          k = block ? 2 : 1;
        return (
          <span
            key={i}
            className={block ? "formula-block" : "formula-inline"}
            dangerouslySetInnerHTML={{
              __html: katex.renderToString(s.slice(k, -k), {
                displayMode: block,
                trust: false,
                throwOnError: false,
                maxSize: 15,
                maxExpand: 500,
              }),
            }}
          />
        );
      })}
    </>
  );
}
const snippets = {
  "Phân số": "\\frac{a}{b}",
  Căn: "\\sqrt{x}",
  "Lũy thừa": "x^{n}",
  "Chỉ số": "x_{i}",
  "Tích phân": "\\int_a^b f(x)\\,dx",
  Tổng: "\\sum_{i=1}^{n} i",
  "Ma trận": "\\begin{pmatrix}a&b\\\\c&d\\end{pmatrix}",
  Hệ: "\\begin{cases}x+y=1\\\\x-y=0\\end{cases}",
};
export function ContentTools({
  personalCard = false,
  value,
  set,
  images = true,
  questionIndex,
}: {
  value: string;
  set: (v: string) => void;
  personalCard?: boolean;
  images?: boolean;
  questionIndex?: number;
}) {
  const dialog = useRef<HTMLDialogElement>(null),
    [latex, write] = useState(""),
    [block, toggle] = useState(false),
    [busy, loading] = useState(false),
    { id: attemptId } = useParams();
  const [open, setOpen] = useState(false),
    [selected, select] = useState<{ at: number; length: number } | null>(null);
  const current = useRef({ value, set });
  current.current = { value, set };
  const entries = Array.from(
    value.matchAll(
      /\[\[ảnh:[a-f0-9-]{36}\]\]|\$\$[\s\S]+?\$\$|(?<!\\)\$(?!\s)[^\n$]+?(?<!\\)\$/g,
    ),
  );
  function edit(raw: string, at: number) {
    const display = raw.startsWith("$$"),
      length = display ? 2 : 1;
    select({ at, length: raw.length });
    toggle(display);
    write(raw.slice(length, -length));
    setOpen(true);
    dialog.current?.showModal();
  }
  const [progress, report] = useState(0);
  async function upload(file?: File) {
    if (!file || busy) return;
    loading(true);
    report(0);
    try {
      await task(async () => {
        if (
          !["image/png", "image/jpeg", "image/webp"].includes(file.type) ||
          !file.size ||
          file.size > 12 * 1024 * 1024
        )
          throw new Error(
            "Chọn ảnh PNG, JPEG hoặc WebP có dung lượng tối đa 12 MB. Máy chủ có thể giới hạn thấp hơn.",
          );
        const r = await api.post("/images", file, {
          headers: { "Content-Type": file.type },
          params: personalCard ? { personalCard: "1" } : { attemptId, index: questionIndex },
          onUploadProgress: (ev) =>
            report(Math.min(100, Math.round((100 * ev.loaded) / file.size))),
        });
        current.current.set(
          current.current.value + " [[ảnh:" + r.data.id + "]]",
        );
      }, "Đã chèn ảnh");
    } finally {
      loading(false);
    }
  }
  const delimiter = block ? "$$" : "$",
    formula = delimiter + latex + delimiter;
  return (
    <div className="content-tools">
      <button
        type="button"
        onClick={() => {
          select(null);
          write("");
          setOpen(true);
          dialog.current?.showModal();
        }}
      >
        Chèn công thức
      </button>
      {images && (
        <label
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            void upload(e.dataTransfer.files[0]);
          }}
          title="Thả ảnh vào đây hoặc chọn tệp"
        >
          Chèn ảnh {busy && <progress value={progress} max={100} />}
          <input
            type="file"
            disabled={busy}
            accept="image/png,image/webp,image/jpeg"
            onChange={(e) => {
              void upload(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </label>
      )}
      <dialog
        ref={dialog}
        onClose={() => setOpen(false)}
        aria-label="Soạn công thức"
      >
        {open && (
          <>
            <label>
              Mã LaTeX
              <textarea value={latex} onChange={(e) => write(e.target.value)} />
            </label>
            <div className="actions">
              {Object.entries(snippets).map(([label, s]) => (
                <button
                  type="button"
                  key={label}
                  onClick={() => write(latex + s)}
                >
                  {label}
                </button>
              ))}
            </div>
            <label>
              <input
                type="checkbox"
                checked={block}
                onChange={(e) => toggle(e.target.checked)}
              />
              Hiển thị riêng dòng
            </label>
            <p>
              <RichText value={formula} />
            </p>
            <button
              type="button"
              disabled={!latex.trim()}
              onClick={() => {
                set(
                  selected
                    ? value.slice(0, selected.at) +
                        formula +
                        value.slice(selected.at + selected.length)
                    : value + formula,
                );
                dialog.current?.close();
                write("");
              }}
            >
              Chèn
            </button>
            <button type="button" onClick={() => dialog.current?.close()}>
              Hủy
            </button>
          </>
        )}
      </dialog>
      {entries.length > 0 && (
        <details>
          <summary>Sửa công thức và hình ảnh</summary>
          {entries.map((m, i) => (
            <div key={m.index}>
              {m[0].startsWith("$") ? (
                <button type="button" onClick={() => edit(m[0], m.index)}>
                  Sửa công thức {i + 1}
                </button>
              ) : (
                <small>Hình ảnh {i + 1}</small>
              )}{" "}
              <button
                type="button"
                onClick={() =>
                  set(
                    value.slice(0, m.index) +
                      value.slice(m.index + m[0].length),
                  )
                }
              >
                Xóa
              </button>
            </div>
          ))}
        </details>
      )}
      {/(\$|\[\[ảnh:)/.test(value) && (
        <div className="content-preview">
          <RichText value={value} />
        </div>
      )}
    </div>
  );
}
