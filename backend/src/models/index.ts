import { Schema, model } from "mongoose";
import { randomUUID, randomBytes } from "node:crypto";
import type { ExamInput, Question, Section } from "../validators/domain.js";
const key = { type: String, default: () => randomUUID() };
export const newCode = () => randomBytes(5).toString("hex").toUpperCase();
const text = { type: String, required: true } as const;
const emailChallenge = new Schema({
  email: String, tokenHash: String, codeHash: String, expiresAt: Date,
  sentAt: Date, attempts: Number, version: Number,
}, { _id: false });
const consentFields = {
  adult:{type:Boolean, required:true}, terms:{type:Boolean,required:true}, privacy:{type:Boolean,required:true},
  termsVersion:text, privacyVersion:text, acceptedAt:{type:Date,required:true},
} as const;
const guestLog = new Schema({guestId:text,...consentFields});
guestLog.index({guestId:1, termsVersion:1, privacyVersion:1},{unique:true});
export const GuestConsent = model("GuestConsent", guestLog);
export const User = model(
  "User",
  new Schema(
    {
      _id: key,
      consents:{type:[new Schema(consentFields,{_id:false})],select:false,default:undefined},
      fullName: text,
      email: { ...text, unique: true },
      password: { ...text, select: false },
      role: { ...text, enum: ["teacher", "student"] },
      status: { type: String, default: "active" },
      avatar: String,
      emailVerified: { type: Boolean, default: false },
      emailConfirmation: { type: emailChallenge, select: false },
      emailReplacement: { type: emailChallenge, select: false },
      passwordRecovery: { type: emailChallenge, select: false },
      pendingEmail: String,
      verifyHash: { type: String, select: false, index: true, sparse: true },
      verifyExpires: Date,
      version: { type: Number, default: 0 },
    },
    { timestamps: true },
  ),
);
for (const field of ["emailConfirmation", "emailReplacement", "passwordRecovery"]) {
  User.schema.index({ [field + ".tokenHash"]: 1 }, { sparse: true });
}
export const Session = model(
  "Session",
  new Schema(
    {
      _id: key,
      userId: { ...text, index: true },
      version: { type: Number, required: true },
      tokenHash: { ...text, unique: true, select: false },
      expiresAt: { type: Date, required: true, expires: 0 },
      revokedAt: Date,
    },
    { timestamps: true },
  ),
);
export const Classroom = model(
  "Class",
  new Schema(
    {
      _id: key,
      name: text,
      description: String,
      joinCode: { ...text, unique: true, default: newCode },
      teacherId: { ...text, index: true },
      members: { type: [String], index: true },
      status: { type: String, default: "active" },
    },
    { timestamps: true },
  ),
);
export const Folder = model(
  "ExamFolder",
  new Schema(
    { _id: key, name: text, teacherId: { ...text, index: true } },
    { timestamps: true },
  ),
);
const sectionSchema = new Schema<Section>(
  { title: String, material:String, count: Number, group: String },
  { _id: false },
);
type ExamDoc = Omit<ExamInput, "startAt" | "endAt"> & {
  _id: string;
  teacherId: string;
  folderId?: string | null;
  code: string;
  startAt: Date | null;
  endAt: Date | null;
  status: "draft" | "published" | "archived" | "trashed";
  createdAt: Date;
  updatedAt: Date;
};
type SnapshotQuestion = Question & { correctIds?: string[] };
const questionSchema = new Schema<SnapshotQuestion>(
  {
    questionId: String,
    optionIds: { type: [String], default: undefined },
    correctIds: { type: [String], default: undefined },
    shuffleStatements: Boolean,
    text: String,
    type: { type: String, enum: ["single", "multiple","boolean","short","essay"] },
    essay: Schema.Types.Mixed, topic: String,
    options: [String],
    correct: [Number],
    accepted: {type:[String],default:undefined},
    scale: {type:[Number],default:undefined},
    points: Number,
    explanation: String,
  },
  { _id: false },
);
const settingsSchema = new Schema<ExamInput["settings"]>(
  {
    essayGrading:{type:String,enum:["teacher","gemini"]},
    scoring:String, mode:String, retryWrong:Boolean,
    allowGuest: Boolean,
    attemptLimit: { type: Number, default: 0, required: true, min: 0, cast: false, validate: Number.isSafeInteger },
    sectionOrder: String,
    hideSections: Boolean,
    restartNumbers: Boolean,
    shareRanking: Boolean,
    shuffleQuestions: { type: Boolean, default: true },
    shuffleAnswers: { type: Boolean, default: true },
    showScore: Boolean,
    showCorrect: Boolean,
    allowReview: Boolean,
    showExplanation: Boolean,
  },
  { _id: false },
);
export const Exam = model(
  "Exam",
  new Schema<ExamDoc>(
    {
      _id: key,
      folderId: { type: String, index: true },
      sections: [sectionSchema],
      title: text,
      gradeLevel: String,
      subject: String,
      purpose: String,
      description: String,
      instructions: String,
      classIds: { type: [String], index: true },
      examType: String,
      duration: Number,
      startAt: Date,
      endAt: Date,
      maxScore: Number,
      passScore: Number,
      settings: settingsSchema,
      questions: [questionSchema],
      teacherId: { ...text, index: true },
      code: { ...text, unique: true, default: newCode },
      status: { type: String, default: "draft" },
    },
    { timestamps: true },
  ),
);
export type EssayReview = {
  index:number; status:"pending"|"grading"|"ai_graded"|"reviewing"|"finalized"|"failed";
  queued:boolean; tries:number; lease?:string; availableAt?:Date; error?:string;
  suggestion?:import("../services/gemini.js").Suggestion;
  finalScore?:number;
  teacherScore?:number; teacherFeedback?:string; feedbackDraft?:{text:string;version:string}; gradedBy?:string; finalizedAt?:Date;
  history:{score:number; feedback:string; by:string; at:Date}[];
};
type AttemptDoc = {
  _id: string;
  examId: string;
  teacherId: string;
  classIds: string[];
  actor: string;
  userId: string | null;
  guestId: string | null;
  name: string;
  title: string;
  sections: Section[];
  ordinal: number;
  questions: SnapshotQuestion[];
  settings: ExamInput["settings"];
  maxScore: number;
  passScore: number;
  answers: (number[] | string)[];
  bookmarks?:number[];reviewed?:number[];
  examCode?:string;
  subject?:string;
  objectivePoints?:number;
  essays?:EssayReview[];
  learning?:{at:Date;index:number;goal:number;pending?:boolean}[];
  pendingFinish?:boolean;
  practiceOperation?:string;
  practiceIndex:number;
  reviewIndex:number;
  checked:number[];
  flags: number[];
  revision: number;
  startedAt: Date;
  deadline: Date;
  submittedAt: Date | null;
  score: number;
  correctCount: number;
  wrongCount: number;
  unansweredCount: number;
  status: "active" | "submitted";
};
const attemptSchema = new Schema<AttemptDoc>(
  {
    _id: key,
    examId: { ...text, index: true },
    teacherId: { ...text, index: true },
    classIds: [String],
    actor: text,
    userId: { type: String, index: true },
    guestId: String,
    name: text,
    title: text,
    sections: [sectionSchema],
    ordinal: Number,
    questions: [questionSchema],
    settings: settingsSchema,
    maxScore: Number,
    passScore: Number,
    bookmarks:{type:[Number],default:undefined},reviewed:{type:[Number],default:undefined},
    examCode:String, subject:String, objectivePoints:Number, essays:{type:[Schema.Types.Mixed],default:undefined},
    answers: [Schema.Types.Mixed],
    pendingFinish:Boolean,
    learning:{type:[Schema.Types.Mixed],default:undefined},
    reviewIndex:{type:Number,default:0}, practiceOperation:String, practiceIndex:{type:Number,default:0}, checked:[Number],
    flags: [Number],
    revision: { type: Number, default: 0 },
    startedAt: Date,
    deadline: Date,
    submittedAt: Date,
    score: Number,
    correctCount: Number,
    wrongCount: Number,
    unansweredCount: Number,
    status: { type: String, default: "active" },
  },
  { timestamps: true },
);
attemptSchema.index({ examId: 1, actor: 1, ordinal: 1 }, { unique: true });
attemptSchema.index({ status: 1, deadline: 1 });
attemptSchema.index({ userId: 1, startedAt: -1, _id: 1 });
attemptSchema.index({"learning.pending":1},{sparse:true});
attemptSchema.index({pendingFinish:1},{sparse:true});
attemptSchema.index({"essays.queued":1,"essays.availableAt":1});
export const Attempt = model("ExamAttempt", attemptSchema);
