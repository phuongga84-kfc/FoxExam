import {processEssay} from "./services/essays.js";
import mongoose from "mongoose";
import { env } from "./config/env.js";
import { app } from "./app.js";
import { recoverPractice } from "./services/smart.js";
import { expire } from "./services/attempts.js";
const { MONGODB_URI, MONGODB_USERNAME, MONGODB_PASSWORD, MONGODB_DATABASE } =
  env;
if (Boolean(MONGODB_USERNAME) !== Boolean(MONGODB_PASSWORD)) {
  throw Error("Cần điền đủ MONGODB_USERNAME và MONGODB_PASSWORD");
}
try {
  await mongoose.connect(MONGODB_URI, {
    dbName: MONGODB_DATABASE,
    ...(MONGODB_USERNAME && MONGODB_PASSWORD
      ? { auth: { username: MONGODB_USERNAME, password: MONGODB_PASSWORD } }
      : {}),
  });
} catch {
  console.error(
    "Không kết nối được MongoDB. Kiểm tra URI, tài khoản database và IP của backend trong Atlas.",
  );
  process.exit(1);
}
await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
const server = app.listen(env.PORT, () =>
  console.log("FoxExam API listening on " + env.PORT),
);
let busy = false;
const timer = setInterval(async () => {
  if (busy) return;
  busy = true;
  try {
    await expire();
    await recoverPractice();
  } catch {
    console.error("Could not finalize expired attempts");
  } finally {
    busy = false;
  }
}, 15000);
let grading=false;
const worker=setInterval(async()=>{
 if(grading)return;
 grading=true;
 try {await processEssay()} catch {console.error("Không thể xử lý hàng đợi tự luận")} finally {grading=false}
},3000);
function shutdown() {
  clearInterval(timer);
  clearInterval(worker);
  server.close(() => void mongoose.disconnect());
}
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
