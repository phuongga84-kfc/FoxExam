import { importWordPaper } from "./wordPaper";
import type JSZip from "jszip";
declare module "jszip" {
  interface JSZipObject {
    internalStream(type: "uint8array"): JSZip.JSZipStreamHelper<Uint8Array>;
  }
}
export async function readWord(file: File) {
  if (!/\.docx$/i.test(file.name) || file.size > 10 * 1024 * 1024)
    throw Error("Chọn tệp .docx nhỏ hơn 10 MB.");
  const { default: Zip } = await import("jszip");
  const doc = (await Zip.loadAsync(await file.arrayBuffer())).file(
    "word/document.xml",
  );
  if (!doc) throw Error("Tệp không chứa tài liệu Word.");
  const text = await new Promise<string>((resolve, reject) => {
    const stream = doc.internalStream("uint8array"),
      decoder = new TextDecoder();
    let length = 0,
      value = "";
    stream
      .on("data", (chunk) => {
        length += chunk.length;
        if (length > 4 * 1024 * 1024) {
          stream.pause();
          reject(Error("Nội dung Word quá lớn."));
          return;
        }
        value += decoder.decode(chunk, { stream: true });
      })
      .on("error", reject)
      .on("end", () => resolve(value + decoder.decode()))
      .resume();
  });
  const xml = new DOMParser().parseFromString(text, "application/xml");
  if (xml.querySelector("parsererror"))
    throw Error("Nội dung Word không hợp lệ.");
  const ns = xml.documentElement.namespaceURI;
  const value = Array.from(xml.getElementsByTagNameNS(ns, "p"), (p) =>
    Array.from(p.getElementsByTagNameNS(ns, "*"), (n) =>
      n.localName === "t"
        ? n.textContent
        : n.localName === "br"
          ? "\n"
          : n.localName === "tab"
            ? "\t"
            : "",
    ).join(""),
  ).join("\n");
  if (!value.trim()) throw Error("Không tìm thấy văn bản trong tài liệu.");
  return importWordPaper(value);
}
