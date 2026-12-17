import { chromium, request, expect as baseExpect } from "@playwright/test";
import { mkdirSync, writeFileSync, existsSync, readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import assert from "node:assert/strict";
const mode = process.argv[2];
assert.ok(["before", "after", "production", "prepare"].includes(mode));
const live = mode === "production",
  before = mode === "before";
const expect = baseExpect.configure({ timeout: live ? 30000 : 10000 });
const url = live ? "https://exam.foxlabs.id.vn" : "http://127.0.0.1:5368";
const api = live ? "https://examapi.foxlabs.id.vn/api" : url + "/api";
const dir = "reports/practice/" + mode + "/";
mkdirSync(dir, { recursive: true });
const stamp = randomBytes(6).toString("hex");
const client = await request.newContext({ extraHTTPHeaders: { Origin: url } });
async function post(path, data = {}, token) {
  const r = await client.post(api + path, {
    data,
    headers: token ? { Authorization: "Bearer " + token } : {},
    maxRedirects: 0,
  });
  if (!r.ok())
    throw Error(path + " " + r.status() + " " + (await r.json()).message);
  return r.json();
}
function generate(role) {
  return {
    email: "foxqa" + stamp + role + "@example.test",
    password: randomBytes(18).toString("hex"),
  };
}
async function account(role, credentials = generate(role)) {
  await post("/auth/register", {
    consent: live ? undefined : { adult: true, terms: true, privacy: true, termsVersion: "1.0", privacyVersion: "1.0" },
    ...credentials,
    confirmPassword: credentials.password,
    role,
    fullName: "QA " + role + " " + stamp,
  });
  return {
    ...credentials,
    token: (await post("/auth/login", credentials)).accessToken,
  };
}
// Keep live test credentials out of reports and reuse the same private class across reruns.
const vault = ".local/practice-qa.dpapi";
function protect(input, decrypt = false) {
  const command = decrypt
    ? "$s=ConvertTo-SecureString ([Console]::In.ReadToEnd());[System.Net.NetworkCredential]::new('',$s).Password"
    : "ConvertFrom-SecureString (ConvertTo-SecureString ([Console]::In.ReadToEnd()) -AsPlainText -Force)";
  return execFileSync(
    process.env.FOX_QA_SHELL || "pwsh.exe",
    ["-NoProfile", "-NonInteractive", "-Command", command],
    { input, encoding: "utf8", windowsHide: true },
  ).trim();
}
function loadPair() {
  return JSON.parse(protect(readFileSync(vault, "utf8"), true));
}
if (mode === "prepare") {
  mkdirSync(".local", { recursive: true });
  assert.ok(!existsSync(vault), "QA credentials already saved");
  const pair = { teacher: generate("teacher"), student: generate("student") };
  const encrypted = protect(JSON.stringify(pair));
  assert.ok(
    encrypted.length > 100 && !encrypted.includes(pair.teacher.password),
  );
  writeFileSync(vault, encrypted, { flag: "wx" });
  if (JSON.stringify(pair) !== JSON.stringify(loadPair()))
    throw Error("QA vault verification failed");
  console.log("Local vault verified. No registration.");
  await client.dispose();
  process.exit(0);
}
async function setup() {
  const pair = live ? loadPair() : undefined;
  const record = vault + ".class.json";
  if (live && existsSync(record))
    return { ...pair, ...JSON.parse(readFileSync(record, "utf8")) };
  if (live) writeFileSync(vault + ".started", "1", { flag: "wx" });
  const teacher = await account("teacher", pair?.teacher);
  const student = await account("student", pair?.student);
  const room = await post(
    "/classes",
    { name: "QA Practice " + stamp },
    teacher.token,
  );
  await post("/classes/join", { code: room.joinCode }, student.token);
  const exercise = await post(
    "/exams",
    {
      title: "QA luyện tập",
      description: "",
      instructions: "",
      duration: 45,
      startAt: null,
      endAt: null,
      maxScore: 10,
      passScore: 5,
      examType: "class",
      classIds: [room._id],
      settings: {
        mode: "practice",
        attemptLimit: 0,
        shuffleQuestions: true,
        shuffleAnswers: true,
        showScore: true,
        allowReview: true,
        allowGuest: false,
        showCorrect: false,
        showExplanation: false,
        retryWrong: true,
      },
      questions: [1, 2, 3, 4, 5].map((i) => ({
        type: "single",
        text: "Tính " + i + " + 10",
        options: [10 + i, 20 + i, 30 + i, 40 + i].map(String),
        correct: [0],
        explanation: "",
        points: 1,
      })),
    },
    teacher.token,
  );
  assert.deepEqual(exercise.classIds, [room._id]);
  assert.equal(exercise.examType, "class");
  assert.equal(exercise.settings.allowGuest, false);
  await post("/exams/" + exercise._id + "/publish", {}, teacher.token);
  const fixture = {
    student: { email: student.email, password: student.password },
    exercise: { _id: exercise._id },
  };
  if (live) {
    writeFileSync(
      record,
      JSON.stringify({ exercise: fixture.exercise, classId: room._id }),
      { flag: "wx" },
    );
  }
  return fixture;
}
const { student, exercise } = await setup();
const browser = await chromium.launch({ channel: "chrome" });
const resume = live && process.argv.includes("--resume") ?
  JSON.parse(readFileSync(dir+"results.json","utf8")) : null;
const rows = resume?.rows.filter(row=>row.score===6) ?? [];
const diagnostics = resume?.diagnostics ?? [];
const sizes = [
  [320, 568],
  [360, 800],
  [390, 844],
  [430, 932],
  [768, 1024],
  [1366, 768],
];
const button = (p, name) => p.getByRole("button", { name, exact: true });
async function check(width, height) {
  const p = await browser.newPage({
    baseURL: url,
    viewport: { width, height },
    hasTouch: width < 1000,
    isMobile: width < 1000,
  });
  p.setDefaultTimeout(live ? 35000 : 12000);
  const errors = [];
  p.on("response", (r) => {
    if (r.status() >= 400)
      errors.push(r.status() + " " + new URL(r.url()).pathname);
  });
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text().slice(0, 180));
  });
  p.on("requestfailed", (r) => {
    if (r.failure()?.errorText !== "net::ERR_ABORTED")
      errors.push(new URL(r.url()).pathname + " " + r.failure()?.errorText);
  });
  await p.addInitScript(() => {
    window.tones = [];
    const start = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (...args) {
      window.tones.push(this.frequency.value);
      return start.apply(this, args);
    };
    window.shifts = [];
    new PerformanceObserver((list) => {
      for (const e of list.getEntries())
        window.shifts.push({ value: e.value, input: e.hadRecentInput });
    }).observe({ type: "layout-shift", buffered: true });
  });
  try {
    await p.goto("/login");
    await p.getByLabel("Email").fill(student.email);
    await p.getByLabel("Mật khẩu", { exact: true }).fill(student.password);
    await button(p, "Đăng nhập").click();
    await expect(p).toHaveURL(/\/app$/, { timeout: 30000 });
    const go = async () => {
      await p.goto("/app/exams/" + exercise._id);
      const load = p.waitForResponse(
        (r) => /\/api\/attempts\/[^/?]+$/.test(r.url()) && r.ok(),
      );
      await button(p, "Bắt đầu / tiếp tục").click();
      const run = await (await load).json();
      await expect(p.locator(".practice-body .exam-option")).toHaveCount(4);
      await p.evaluate(() => document.fonts.ready);
      return run;
    };
    const run = await go();
    const checks = [];
    p.on("request", (r) => {
      if (r.url().endsWith("/practice") && r.postDataJSON()?.action === "check")
        checks.push({
          index: r.postDataJSON().index,
          id: r.postDataJSON().sync.id,
        });
    });
    if (before && (await button(p, "Thử lại").isVisible()))
      await button(p, "Thử lại").click();
    const options = p.locator(".practice-body .exam-option");
    const order = () => options.locator("span:nth-child(3)").allTextContents();
    const pick = async (correct) => {
      const text = await p.locator(".exam-question h2").innerText();
      const key = String(Number(text.match(/Tính (\d+)/)[1]) + 10);
      const i = (await order()).findIndex(
        (v) => (v.trim() === key) === correct,
      );
      assert.ok(i >= 0);
      await options.nth(i).click();
    };
    const snap = async (name) => {
      await p.waitForTimeout(250);
      await p.screenshot({ path: dir + width + "-" + name + ".png" });
    };
    const box = async (name) => {
      const b = button(p, name);
      await expect(b).toBeVisible();
      return b.boundingBox();
    };
    const shot = { width, height, attempt: run._id };
    rows.push(shot);
    await pick(false);
    if (!before) {
      await p.reload();
      await expect(p.locator(".exam-option input:checked")).toHaveCount(1);
      await expect(button(p, "Kiểm tra")).toBeEnabled();
    }
    await snap("check");
    shot.check = await box("Kiểm tra");
    const initialScroll = await p.evaluate(() => [
      scrollY,
      document.querySelector(".practice-scroll")?.scrollTop,
    ]);
    const original = await order();
    await button(p, "Kiểm tra").click();
    await expect(p.locator(".response h2")).toHaveText("Chưa chính xác");
    await snap("wrong");
    shot.retry = await box("Thử lại");
    if (before) {
      console.log(width, shot.check, shot.retry);
      return;
    }
    await scenarios({
      p,
      button,
      run,
      options,
      order,
      pick,
      snap,
      box,
      shot,
      go,
      errors,
      checks,
      initialScroll,
      original,
    });
    console.log("PASS", width);
  } catch (e) {
    await p.screenshot({ path: dir + width + "-failure.png" }).catch(() => {});
    console.log((await p.locator("body").innerText()).slice(-500));
    throw e;
  } finally {
    diagnostics.push({ width, errors });
    writeFileSync(
      dir + "results.json",
      JSON.stringify({ rows, diagnostics }, null, 2),
    );
    await p.close();
  }
}
try {
  for (const [w, h] of sizes) {
    if(rows.some(r=>r.width===w)) continue;
    try {
      await check(w,h);
    } catch(error) {
      if(!live || rows.at(-1)?.score!==6 || rows.at(-1)?.width!==w) throw error;
      console.error("Network or console check failed",w,error.message);
      process.exitCode=1;
    }
  }
  if (!before)
    for (let i = 1; i < rows.length; i++) {
      const prev = rows[i - 1].order,
        cur = rows[i].order;
      assert.notDeepEqual(
        prev.map((q) => q[0]),
        cur.map((q) => q[0]),
      );
      for (const q of cur)
        assert.notDeepEqual(
          q,
          prev.find((t) => t[0] === q[0]),
        );
    }
  console.log("Completed", mode, rows.length);
} finally {
  await browser.close();
  await client.dispose();
}

async function scenarios({
  p,
  button,
  run,
  options,
  order,
  pick,
  snap,
  box,
  shot,
  go,
  errors,
  checks,
  initialScroll,
  original,
}) {
  const b = (name) => button(p, name);
  const action = async (name) => b(name).click();
  const next = "Câu tiếp theo",
    retry = "Thử lại",
    check = "Kiểm tra";
  const feedback = p.locator(".response h2");
  const progress = p.getByRole("progressbar", { name: "Tiến độ luyện tập" });
  const combo = p.locator(".chain strong");
  const tones = () => p.evaluate(() => window.tones);
  const shift = () => p.evaluate(() => window.shifts);
  const expectPrimary = async (name, left) => {
    assert.deepEqual(await box(name), shot.check);
    assert.ok(shot.check.height >= 48 && shot.check.x >= shot.width / 2);
    await expect(b(name)).toHaveCSS("background-color", "rgb(37, 99, 235)");
    if (left) {
      const a = await box(left);
      assert.ok(a.x + a.width < shot.check.x && a.height === shot.check.height);
      await expect(b(left)).toHaveCSS("background-color", "rgb(255, 255, 255)");
    }
    assert.ok(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
  };
  assert.deepEqual(await order(), original);
  assert.deepEqual(
    await p.evaluate(() => [
      scrollY,
      document.querySelector(".practice-scroll").scrollTop,
    ]),
    initialScroll,
  );
  shot.shifts = await shift();
  shot.wrongSound = await tones();
  assert.ok(shot.wrongSound.includes(392) && shot.wrongSound.includes(330));
  await expectPrimary(retry, next);
  await expect(combo).toHaveText("Combo 0");
  const clock = await p.locator("time").innerText();
  await expect(p.locator("time")).not.toHaveText(clock);
  const star = p.getByRole("button", { name: "Đánh dấu câu hỏi" });
  const toggled = String((await star.getAttribute("aria-pressed")) !== "true");
  const saved = p.waitForResponse(
    (r) => r.url().endsWith("/smart/memory") && r.ok(),
  );
  await star.click();
  await saved;
  await expect(star).toHaveAttribute("aria-pressed", toggled);
  await p.reload();
  await expect(feedback).toHaveText("Chưa chính xác");
  await expect(star).toHaveAttribute("aria-pressed", toggled);
  await expectPrimary(retry, next);
  const xp = p.locator(".sl-top b");
  await expect(xp).toContainText("XP");
  const originalXP = await xp.innerText();
  await action(retry);
  await expectPrimary(check, "Bỏ qua");
  await expect(b(check)).toBeDisabled();
  await expect(options.first().locator("input")).toBeEnabled();
  await snap("retry");
  await p.reload();
  await expect(b(check)).toBeDisabled();
  await expect(feedback).toHaveCount(0);
  await expectPrimary(check, "Bỏ qua");
  for (let j = 0; j < 3; j++) {
    assert.deepEqual(await order(), original);
    await pick(false);
    await action(check);
    await expect(feedback).toHaveText("Chưa chính xác");
    await expectPrimary(retry, next);
    await action(retry);
  }
  await pick(true);
  await b(check).evaluate((el) => {
    for (let i = 0; i < 12; i++) el.click();
  });
  await expect(feedback).toHaveText("Chính xác!");
  await expectPrimary(next);
  await expect(combo).toHaveText("Combo 0");
  await expect(xp).toHaveText(originalXP);
  await expect(progress).toHaveAttribute("value", "1");
  shot.correctSound = await tones();
  assert.ok(shot.correctSound.includes(660) && shot.correctSound.includes(988));
  await p.reload();
  await expect(feedback).toHaveText("Chính xác!");
  await expect(combo).toHaveText("Combo 0");
  assert.deepEqual(await order(), original);
  await expectPrimary(next);
  await action(next);
  await expect(p.locator(".sl-index")).toContainText("2/5");
  await pick(false);
  await action(check);
  await expectPrimary(retry, next);
  await action(next);
  await expect(p.locator(".sl-index")).toContainText("3/5");
  await p.reload();
  await expect(b(check)).toBeDisabled();
  await expectPrimary(check, "Bỏ qua");
  for (let j = 3; j <= 5; j++) {
    await expect(p.locator(".sl-index")).toContainText(j + "/5");
    await pick(true);
    await b(check).evaluate((el) => {
      for (let i = 0; i < 10; i++) el.click();
    });
    await expect(feedback).toHaveText("Chính xác!");
    await expect(combo).toHaveText("Combo " + (j - 2));
    await expect(progress).toHaveAttribute("value", String(j));
    if (j === 3) {
      await snap("correct");
      await p.reload();
      await expect(feedback).toHaveText("Chính xác!");
      await expect(combo).toHaveText("Combo 1");
      await expectPrimary(next);
    }
    if (j < 5) await action(next);
  }
  await expect(p.locator(".chain small")).toContainText("3");
  await expectPrimary("Hoàn thành");
  const result = p.waitForResponse(
    (r) => r.url().endsWith("/" + run._id + "/result") && r.ok(),
  );
  await action("Hoàn thành");
  const res = await (await result).json();
  assert.equal(res.score, 6);
  shot.checks = checks;
  // Reload can replay an unacknowledged operation. Only the original sync ID may recur.
  const operations = new Map(checks.map(({ id, index }) => [id, index]));
  assert.ok(
    checks.every(({ id, index }) => id && operations.get(id) === index),
  );
  assert.deepEqual([...operations.values()], [0, 1, 2, 3, 4]);
  shot.score = res.score;
  await expect(p.locator(".result-summary")).toBeVisible();
  shot.order = run.questions.map((q) => [q.text, ...q.options]);
  assert.ok(
    !errors.some(
      (e) =>
        !/^401 \/api\/auth\/refresh$|^Failed to load resource: the server responded with a status of 401/.test(
          e,
        ),
    ),
    errors.join(","),
  );
}
