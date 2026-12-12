import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
import { randomBytes } from "node:crypto";
const db = await MongoMemoryServer.create();
Object.assign(process.env, {
  JWT_SECRET: randomBytes(48).toString("hex"),
  MONGODB_URI: db.getUri(),
  WEB_ORIGIN: "http://127.0.0.1:"+Number(process.env.FOX_E2E_WEB_PORT||5191),
  NODE_ENV: "test",
  GEMINI_API_KEY: "",
  GEMINI_MODEL: "",
  SMTP_URL: "",
  MAIL_FROM: "",
});
// Only the QA worker owns this private IPC channel. No test endpoints or external SMTP.
if(process.send && process.env.FOX_QA_RUN?.startsWith("FOXTEST")){
 const send=process.send.bind(process);
 process.env.SMTP_URL="smtp://localhost:2525";
 process.env.MAIL_FROM="qa@example.test";
 const {default:mailer}=await import("nodemailer")
 const transport=mailer.createTransport({jsonTransport:true})
 Object.assign(mailer,{createTransport:()=>({...transport,async sendMail(mail:{to:string;text:string}){
 if(!mail.to.toLowerCase().startsWith(process.env.FOX_QA_RUN!.toLowerCase())||!mail.to.endsWith("@example.test"))throw Error("Recipient outside sandbox")
 await transport.sendMail(mail)
 send({type:"mail",email:mail.to,code:mail.text.match(/\b\d{6}\b/)?.[0]})
 }})})
}
const { app } = await import("../src/app.js");
await mongoose.connect(db.getUri());
await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
const server = app.listen(
  Number(process.env.FOX_E2E_API_PORT || 4191),
  "127.0.0.1",
);
// Exercise the production queue against the disposable test database only.
const { processEssay } = await import("../src/services/essays.js");
const worker = setInterval(async () => {
  await processEssay(async (question) => ({
    score: question.points,
    maxScore: question.points,
    criteria: question.essay!.rubric.map((c) => ({
      ...c,
      score: c.maxScore,
      comment: "Đạt",
    })),
    feedback: "Đủ ý theo thang điểm",
    strengths: [],
    weaknesses: [],
    suggestions: [],
    confidence: 1,
  }));
}, 1000);
async function close() {
  clearInterval(worker);
  server.close();
  await mongoose.disconnect();
  await db.stop();
  process.exit();
}
if(process.send&&process.env.FOX_QA_RUN?.startsWith("FOXTEST")){
 const {Attempt,User,Classroom,Exam}=await import("../src/models/index.js")
 process.on("message",async msg=>{
 if(msg==="summary")process.send?.({type:"summary",users:await User.countDocuments(),classes:await Classroom.countDocuments(),exams:await Exam.countDocuments(),rows:await Attempt.find().select("name title status score maxScore correctCount wrongCount unansweredCount").lean()})
 if(msg==="close")await close()
 })
 process.once("disconnect",close)
 if(server.listening)process.send({type:"ready"})
 else server.once("listening",()=>process.send?.({type:"ready"}))
}
process.on("SIGTERM", close);
process.on("SIGINT", close);
