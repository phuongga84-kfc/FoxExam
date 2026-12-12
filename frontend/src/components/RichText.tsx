import katex from "katex";
import "katex/dist/katex.min.css";
import {
  createContext,
  useContext,
  Fragment,
  useEffect,
  useRef,
  useState,
} from "react";
import { useParams } from "react-router-dom";
import { api, task } from "../services/api";

export const ImageAttemptContext = createContext<string | undefined>(undefined);
function ImagePreview({ id }: { id: string }) {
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
      .get("/images/" + id, { params: { attemptId }, responseType: "blob" })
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
  }, [id, attemptId]);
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
export function RichText({ value }: { value: string }) {
  const pieces = value.split(
    /(\[\[ảnh:[a-f0-9-]{36}\]\]|\$\$[\s\S]+?\$\$|(?<!\\)\$(?!\s)[^\n$]+?(?<!\\)\$)/g,
  );
  return (
    <>
      {pieces.map((s, i) => {
        if (i % 2 === 0) return <Fragment key={i}>{s}</Fragment>;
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
  value,
  set,
  images = true,
  questionIndex,
}: {
  value: string;
  set: (v: string) => void;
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
        <label>
          Chèn ảnh
          <input
            type="file"
            disabled={busy}
            accept="image/png,image/webp,image/jpeg"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (!file) return;
              loading(true);
              await task(async () => {
                const r = await api.post("/images", file, {
                  headers: { "Content-Type": file.type },
                  params: { attemptId, index: questionIndex },
                });
                current.current.set(
                  current.current.value + " [[ảnh:" + r.data.id + "]]",
                );
              }, "Đã chèn ảnh");
              loading(false);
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
