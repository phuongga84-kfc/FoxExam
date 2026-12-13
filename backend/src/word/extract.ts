import Zip from "jszip";
import { SaxesParser } from "saxes";
import sharp from "sharp";
import { randomUUID } from "node:crypto";

type Node = {
  name: string;
  a: Record<string, string>;
  kids: Node[];
  text: string;
};
export type Line = {
  text: string;
  marks: string[];
  rows?: Line[][];
  span?: number;
  merge?: string;
};
const child = (n: Node | undefined, k: string) =>
  n?.kids.find((x) => x.name === k);
const val = (n: Node | undefined, k: string) => child(n, k)?.a.val;
function all(n: Node | undefined, k: string): Node[] {
  return n?.kids.flatMap((c) => (c.name === k ? [c] : all(c, k))) ?? [];
}
function xml(s: string) {
  const stack: Node[] = [{ name: "", a: {}, kids: [], text: "" }];
  let nodes = 0;
  const p = new SaxesParser();
  p.on("doctype", () => {
    throw Error();
  });
  p.on("opentag", (tag) => {
    if (++nodes > 220000 || stack.length > 80) throw Error();
    const n: Node = {
      name: tag.name.split(":").pop()!,
      a: Object.fromEntries(
        Object.entries(tag.attributes).map(([k, v]) => [k.split(":").pop(), v]),
      ),
      kids: [],
      text: "",
    };
    stack.at(-1)!.kids.push(n);
    stack.push(n);
  });
  p.on("text", (v) => (stack.at(-1)!.text += v));
  p.on("closetag", () => {
    stack.pop();
  });
  p.write(s).close();
  return stack[0].kids[0];
}
function math(n: Node, warn: () => void): string {
  const parts = n.kids.map((k) => math(k, warn)),
    join = parts.join("");
  const get = (k: string) => parts[n.kids.findIndex((x) => x.name === k)] ?? "";
  const e = "{" + get("e") + "}",
    lo = "_{" + get("sub") + "}",
    hi = "^{" + get("sup") + "}";
  switch (n.name) {
    case "f":
      return "\\frac{" + get("num") + "}{" + get("den") + "}";
    case "mfrac":
      return "\\frac{" + parts[0] + "}{" + parts[1] + "}";
    case "msup":
    case "msub":
      return (
        "{" +
        parts[0] +
        "}" +
        (n.name === "msup" ? "^" : "_") +
        "{" +
        parts[1] +
        "}"
      );
    case "msqrt":
      return "\\sqrt{" + join + "}";
    case "rad":
      return "\\sqrt" + (get("deg") ? "[" + get("deg") + "]" : "") + e;
    case "sSup":
      return e + hi;
    case "sSub":
      return e + lo;
    case "sSubSup":
      return e + lo + hi;
    case "limLow":
      return e + "_{" + get("lim") + "}";
    case "limUpp":
      return e + "^{" + get("lim") + "}";
    case "nary":
      return (val(child(n, "naryPr"), "chr") ?? "∫") + lo + hi + e;
    case "acc": {
      const a = val(child(n, "accPr"), "chr");
      if (a === "⃗" || a === "→") return "\\vec" + e;
      if (a === "̂") return "\\hat" + e;
      warn();
      return e;
    }
    case "d": {
      const p = child(n, "dPr");
      return (val(p, "begChr") ?? "(") + join + (val(p, "endChr") ?? ")");
    }
    case "m":
    case "eqArr":
      return (
        "\\begin{matrix}" + parts.filter(Boolean).join("\\\\") + "\\end{matrix}"
      );
    case "mr":
      return parts.join("&");
    case "mi":
    case "mo":
    case "mn":
    case "t":
      return n.text.replace(/−/g, "-").replace(/([{}%$#&_])/g, "\\$1");
    case "mroot":
      return "\\sqrt[" + parts[1] + "]{" + parts[0] + "}";
    case "msubsup":
      return "{" + parts[0] + "}_{" + parts[1] + "}^{" + parts[2] + "}";
    case "bar":
      return "\\overline" + e;
    default:
      if (
        n.kids.length &&
        !/Pr$|^(oMath|math|mrow|r|num|den|e|sup|sub|deg|lim|func|fName|ctrlPr)$/.test(
          n.name,
        )
      )
        warn();
      return join;
  }
}
export async function extract(bytes: Buffer, progress: (s: string) => void) {
  progress("Đang đọc cấu trúc Word");
  if (bytes.readUInt32LE() !== 0x04034b50 || bytes.length > 10485760)
    throw Error();
  const zip = await Zip.loadAsync(bytes);
  const entries = Object.values(zip.files);
  if (
    entries.length > 1500 ||
    entries.some((f) =>
      /vbaProject|(^|\/)\.\.(\/|$)|^\/|[\\:]/i.test(
        f.unsafeOriginalName ?? f.name,
      ),
    )
  )
    throw Error();
  let total = 0,
    over = false;
  async function read(path: string) {
    const f = zip.file(path);
    if (!f) return;
    const chunks: Buffer[] = [];
    return new Promise<Buffer>((resolve, reject) => {
      const stream = f.nodeStream("nodebuffer");
      stream
        .on("data", (chunk: Buffer) => {
          total += chunk.length;
          if (total > 32 * 1024 ** 2) {
            over = true;
            stream.pause();
            reject(Error());
            return;
          }
          chunks.push(chunk);
        })
        .on("end", () => resolve(Buffer.concat(chunks)))
        .on("error", reject);
    });
  }
  async function parse(k: string) {
    const b = await read("word/" + k + (k.endsWith(".rels") ? "" : ".xml"));
    if (b) return xml(b.toString("utf8"));
  }
  const doc = await parse("document"),
    body = child(doc, "body");
  if (!body || doc?.name !== "document") throw Error();
  const styles = new Map(
    all(await parse("styles"), "style").map((s) => [s.a.styleId, s]),
  );
  const numbering = await parse("numbering"),
    nums = all(numbering, "num"),
    defs = all(numbering, "abstractNum"),
    counters = new Map<string, number>();
  const warnings = new Set<string>(),
    assets: Record<string, Buffer> = {},
    images = new Map<string, string>();
  const rels = all(await parse("_rels/document.xml.rels"), "Relationship");
  progress("Đang xử lý công thức và hình ảnh");
  let size = 0,
    formulas = 0,
    imageCount = 0;
  for (const r of rels) {
    if (!/\/image$/.test(r.a.Type)) continue;
    if (
      r.a.TargetMode === "External" ||
      !/^(?:\/word\/)?media\/[^/\\:]+$/i.test(r.a.Target)
    )
      continue;
    try {
      if (images.size >= 100) throw Error();
      const b = await read("word/" + r.a.Target.replace(/^\/word\//, ""));
      if (
        !b ||
        !/^(89504e47|ffd8ff|52494646|47494638|49492a00|4d4d002a)/.test(
          b.subarray(0, 4).toString("hex"),
        )
      )
        throw Error();
      const data = await sharp(b, { limitInputPixels: 16000000 })
        .rotate()
        .resize(2400, 2400, { fit: "inside", withoutEnlargement: true })
        .webp({ quality: 90 })
        .toBuffer();
      size += data.length;
      if (size > 12 * 1024 ** 2) throw Error();
      const id = randomUUID();
      assets[id] = data;
      images.set(r.a.Id, "[[ảnh:" + id + "]]");
    } catch {
      if (over) throw Error();
      warnings.add("Có ảnh không chuyển đổi được hoặc vượt giới hạn.");
    }
  }
  function chain(id?: string, seen = new Set<string>()): Node[] {
    const s = id && styles.get(id);
    if (!s || seen.has(id!) || seen.size > 20) return [];
    seen.add(id!);
    return [...chain(val(s, "basedOn"), seen), s];
  }
  function paragraph(p: Node): Line {
    const pp = child(p, "pPr"),
      base = chain(val(pp, "pStyle"));
    const line: Line = { text: "", marks: [] };
    function add(s: string, style = "") {
      line.text += s;
      for (let i = 0; i < s.length; i++) line.marks.push(style);
    }
    const np =
      child(pp, "numPr") ??
      base
        .map((s) => child(child(s, "pPr"), "numPr"))
        .filter(Boolean)
        .at(-1);
    const id = val(np, "numId"),
      level = val(np, "ilvl") ?? "0";
    if (id && id !== "0") {
      const num = nums.find((x) => x.a.numId === id),
        def = defs.find((x) => x.a.abstractNumId === val(num, "abstractNumId"));
      const ov = num?.kids.find(
        (x) => x.name === "lvlOverride" && x.a.ilvl === level,
      );
      const l = child(ov, "lvl") ?? def?.kids.find((x) => x.a.ilvl === level);
      const key = id + "/" + level,
        idx =
          counters.get(key) ??
          Number(val(ov, "startOverride") ?? val(l, "start") ?? 1);
      counters.set(key, idx + 1);
      for (const k of counters.keys())
        if (k.startsWith(id + "/") && Number(k.split("/")[1]) > Number(level))
          counters.delete(k);
      const fmt = val(l, "numFmt"),
        label =
          fmt === "lowerLetter"
            ? String.fromCharCode(96 + idx)
            : fmt === "upperLetter"
              ? String.fromCharCode(64 + idx)
              : String(idx);
      if (l && fmt !== "bullet")
        add(
          (val(l, "lvlText") ?? "%1.").replace(
            "%" + (Number(level) + 1),
            label,
          ) + " ",
        );
      else if (!l) warnings.add("Không xác định được nhãn danh sách Word.");
    }
    function visit(n: Node, style = "") {
      if (n.name === "r") {
        const rp = child(n, "rPr"),
          flags = new Set<string>();
        let vertical = "";
        for (const pr of [...base, ...chain(val(rp, "rStyle"))]
          .map((s) => child(s, "rPr"))
          .concat(rp)) {
          for (const x of pr?.kids ?? []) {
            if (x.name === "vertAlign") vertical = x.a.val;
            if (["b", "u", "color", "highlight"].includes(x.name)) {
              if (/^(0|none|false|off|auto|000000)$/i.test(x.a.val))
                flags.delete(x.name);
              else flags.add(x.name);
            }
          }
        }
        style = [...flags].join(",");
        if (vertical === "superscript" || vertical === "subscript") {
          add(
            "⟦" +
              vertical.slice(0, 3) +
              ":" +
              all(n, "t")
                .map((t) => t.text)
                .join("") +
              "⟧",
            style,
          );
          return;
        }
      }
      switch (n.name) {
        case "del":
        case "pPr":
        case "rPr":
          return;
        case "AlternateContent": {
          const branch = child(n, "Choice") ?? child(n, "Fallback");
          if (branch) visit(branch, style);
          return;
        }
        case "t":
          add(n.text.replace(/\[\[ảnh:/g, "［［ảnh:"), style);
          return;
        case "br":
        case "cr":
          add("\n");
          return;
        case "tab":
          add("\t");
          return;
        case "oMath":
        case "math": {
          const latex = math(n, () =>
            warnings.add("Công thức phức tạp cần đối chiếu bản gốc."),
          ).trim();
          add(latex ? "$" + latex + "$" : "[Thiếu công thức]", style);
          formulas++;
          return;
        }
        case "hyperlink":
          n.kids.forEach((x) => visit(x, style));
          return;
        case "object":
          if (!all(n, "blip").length && !all(n, "imagedata").length)
            add("[Thiếu công thức]");
          warnings.add(
            "Đối tượng nhúng hoặc MathType cần kiểm tra ảnh xem trước.",
          );
          break;
        case "blip":
        case "imagedata": {
          const token = images.get(n.a.embed ?? n.a.id);
          if (!token) warnings.add("Thiếu ảnh hoặc ảnh liên kết ngoài.");
          add(token ?? "[Thiếu ảnh]", style);
          imageCount++;
          return;
        }
      }
      n.kids.forEach((x) => visit(x, style));
    }
    visit(p);
    return line;
  }
  const lines: Line[] = [];
  function block(n: Node) {
    if (n.name === "p") {
      const l = paragraph(n);
      let offset = 0;
      for (const text of l.text.split("\n")) {
        if (text.trim())
          lines.push({
            text,
            marks: l.marks.slice(offset, offset + text.length),
          });
        offset += text.length + 1;
      }
    } else if (n.name === "tbl") {
      if (all(n, "tbl").length)
        warnings.add("Bảng lồng nhau cần kiểm tra cấu trúc.");
      const rows = all(n, "tr").map((row) =>
        all(row, "tc").map((tc) => {
          const ps = all(tc, "p").map(paragraph),
            pr = child(tc, "tcPr");
          return {
            text: ps.map((p) => p.text).join("\n"),
            marks: ps.flatMap((p) => [...p.marks, ""]),
            span: Number(val(pr, "gridSpan") ?? 1),
            merge: child(pr, "vMerge") ? (val(pr, "vMerge") ?? "continue") : "",
          };
        }),
      );
      lines.push({
        rows,
        text: rows.map((row) => row.map((c) => c.text).join("\t")).join("\n"),
        marks: [],
      });
    } else if (n.name === "altChunk")
      warnings.add("Nội dung nhúng altChunk chưa được đọc.");
    else n.kids.forEach(block);
  }
  block(body);
  if (
    entries.some((f) =>
      /^word\/(?:footnotes|endnotes|header\d+|footer\d+)\.xml$/i.test(f.name),
    )
  )
    warnings.add("Kiểm tra đầu trang, chân trang và chú thích trong bản gốc.");
  return { lines, assets, warnings: [...warnings], formulas, imageCount };
}
