import { randomBytes } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";

const backend = new URL("../backend/", import.meta.url);
async function createEnv(filename, template) {
  const contents = template.replace(/^JWT_SECRET=\r?$/m, () =>
    "JWT_SECRET=" + randomBytes(48).toString("hex"),
  );
  try {
    await writeFile(new URL(filename, backend), contents, { flag: "wx", mode: 0o600 });
    console.log("Đã tạo backend/" + filename);
  } catch (error) {
    if (error.code !== "EEXIST") throw error;
    console.log("Sử dụng backend/" + filename + " hiện có.");
  }
}

let development;
try {
  development = await readFile(new URL(".env", backend), "utf8");
} catch (error) {
  if (error.code !== "ENOENT") throw error;
  development = await readFile(new URL(".env.example", backend), "utf8");
}
await createEnv(".env.development", development);
await createEnv(".env.production", await readFile(new URL(".env.production.example", backend), "utf8"));
