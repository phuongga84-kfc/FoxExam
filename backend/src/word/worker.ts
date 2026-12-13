import { parentPort, workerData } from "node:worker_threads";
import { spawn } from "node:child_process";
import { extract } from "./extract.js";
import { recognize } from "./recognize.js";
const stage = (stage: string) => parentPort!.postMessage({ stage });
async function convert(input: Buffer) {
  const image = process.env.WORD_CONVERTER_IMAGE;
  if (!image || !/@sha256:[a-f0-9]{64}$/.test(image)) throw Error();
  const proc = spawn(
    "docker",
    [
      "run",
      "--pull=never",
      "--rm",
      "-i",
      "--network=none",
      "--read-only",
      "--cap-drop=ALL",
      "--security-opt=no-new-privileges",
      "--user=65534:65534",
      "--memory=512m",
      "--cpus=1",
      "--pids-limit=80",
      "--tmpfs=/tmp:rw,noexec,nosuid,size=128m",
      "-e",
      "HOME=/tmp",
      "--entrypoint",
      "timeout",
      image,
      "20",
      "sh",
      "-ec",
      "cd /tmp && cat > input.doc && soffice -env:UserInstallation=file:///tmp/profile --headless --convert-to docx input.doc >/dev/null && cat input.docx",
    ],
    { windowsHide: true, timeout: 25000, stdio: ["pipe", "pipe", "ignore"] },
  );
  const done = new Promise<boolean>((resolve) => {
    proc.on("error", () => resolve(false));
    proc.on("close", (code) => resolve(code === 0));
  });
  proc.stdin.on("error", () => {});
  proc.stdin.end(input);
  const chunks: Buffer[] = [];
  let length = 0;
  for await (const b of proc.stdout) {
    length += b.length;
    if (length > 10485760) {
      proc.kill();
      throw Error();
    }
    chunks.push(b);
  }
  if (!(await done)) throw Error();
  return Buffer.concat(chunks);
}
async function run() {
  let bytes = Buffer.from(workerData.bytes);
  if (workerData.legacy) {
    stage("Đang chuyển đổi DOC");
    try {
      bytes = await convert(bytes);
    } catch {
      return parentPort!.postMessage({
        error:
          "Không có bộ chuyển đổi DOC cô lập hoặc chuyển đổi thất bại. Hãy lưu thành DOCX.",
      });
    }
  }
  const doc = await extract(bytes, stage);
  const result = recognize(doc, stage);
  if (
    !result.items.length ||
    result.items.length > 1000 ||
    JSON.stringify(result).length > 2500000
  )
    return parentPort!.postMessage({
      error:
        "Không tìm thấy câu hỏi hoặc tài liệu quá lớn. Hãy kiểm tra số câu và chia nhỏ tài liệu.",
    });
  parentPort!.postMessage({ result, assets: doc.assets });
}
run().catch(() =>
  parentPort!.postMessage({
    error: "Cấu trúc Word không hợp lệ hoặc vượt giới hạn xử lý.",
  }),
);
