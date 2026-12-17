import { acceptLegal } from "../../e2e/consent";
import {
  test,
  expect,
  button,
  field,
  link,
  name,
  response,
  run,
} from "./fixture";
import type { Page } from "@playwright/test";
import ExcelJS from "exceljs";
const title = (i: number) => name("De" + i);
const room = (i: number) => name("Lop" + i);
const paper =
  "Câu 1. " +
  name("Hai cộng hai") +
  "\n*A. Bốn\nB. Năm\n\nCâu 2. " +
  name("Ba cộng ba") +
  "\n*A. Sáu\nB. Bảy";
const confirm = async (p: Page, action: string) => {
  await button(p, action).click();
  await button(p, "Xác nhận").click();
};
async function createRoom(p: Page, i: number) {
  console.log("Creating", room(i));
  await p.goto("/app/classes");
  await button(p, "Tạo lớp học").click();
  await field(p, "Tên lớp").fill(room(i));
  await p
    .getByRole("textbox", { name: "Mô tả", exact: true })
    .fill(name("Mô tả"));
  await p
    .getByRole("dialog")
    .getByRole("button", { name: "Tạo lớp", exact: true })
    .click();
  await field(p, "Tìm lớp").fill(room(i));
  await link(p, room(i)).click();
  await expect(p.locator("code")).toBeVisible();
  if (i === 1) {
    await button(p, "Chỉnh sửa lớp").click();
    await p
      .getByRole("textbox", { name: "Mô tả", exact: true })
      .fill(name("Đã sửa"));
    await button(p, "Lưu thay đổi").click();
    await expect(p.getByRole("dialog")).toHaveCount(0);
    await expect(p.locator(".room-heading p")).toHaveText(name("Đã sửa"));
  }
  return { url: p.url(), code: (await p.locator("code").innerText()).trim() };
}
async function createExam(p: Page, i: number) {
  console.log("Creating", title(i));
  await p.goto("/app/exams/new");
  await p.getByRole("textbox", { name: "Văn bản đề thi" }).fill(paper);
  await p.getByLabel("Trọng số điểm").first().fill("2");
  await button(p, "Tiếp tục").click();
  await field(p, "Tên đề thi").fill(title(i));
  await p
    .getByRole("textbox", { name: "Mô tả", exact: true })
    .fill(name("Mô tả " + i));
  await button(p, "Tiếp tục").click();
  if (i <= 2)
    await p.getByRole("checkbox",{name:room(1),exact:true}).check();
  else await p.getByLabel("Ai được phép làm?").selectOption("public");
  await p.getByLabel("Thời gian (phút)").fill(i === 3 ? "1" : "10");
  await p.getByLabel("Số lần làm bài").fill(i === 1 ? "2" : "1");
  if (i === 4) await p.locator("[name=startAt]").fill("2099-01-01T10:00");
  if (i === 5) await p.locator("[name=endAt]").fill("2020-01-01T10:00");
  if (i === 6) await p.locator("input[name=showScore]").uncheck();
  if (i === 2) await p.locator("input[name=shuffleAnswers]").check();
  await button(p, "Lưu bản nháp").click();
  await confirm(p, "Xuất bản");
  await expect(button(p, "Xuất bản")).toHaveCount(0);
  await expect(p.locator("main h1")).toHaveText(title(i));
  const url = p.url();
  return {
    url,
    join:
      i <= 2 ? "" : (await link(p, "Liên kết tham gia").getAttribute("href"))!,
  };
}
type Expected = {
  name: string;
  title: string;
  score: number;
  maxScore: number;
  correctCount: number;
  wrongCount: number;
  unansweredCount: number;
  status: string;
};
const radio = (p: Page, label: string) =>
  p.getByRole("radio", { name: label, exact: true });
async function sit(
  p: Page,
  person: string,
  url: string,
  i: number,
  scenario: number,
  options: {
    reload?: boolean;
    offline?: boolean;
    expire?: boolean;
    double?: boolean;
  } = {},
) {
  await p.goto(url, { waitUntil: "domcontentloaded" });
  const guest = i >= 3;
  if (guest) await field(p, "Tên hiển thị").fill(person);
  const start = p.waitForResponse(
    (r) =>
      r.request().method() === "GET" && /\/api\/attempts\/[^/]+$/.test(r.url()),
  );
  if (guest) await acceptLegal(p);
  await button(p, guest ? "Bắt đầu làm bài" : "Bắt đầu / tiếp tục").click();
  const initial = await (await start).json();
  expect(initial.questions).toHaveLength(2);
  for (const q of initial.questions)
    expect(
      ["correct", "accepted", "grading", "explanation"].some((k) => k in q),
    ).toBe(false);
  await expect(p.locator(".exam-clock")).toBeVisible();
  const clock = await p.locator(".exam-clock").innerText();
  // Independent oracle for weights 2:1 on a ten-point scale.
  const answers = [
    ["Bốn", "Sáu"],
    ["Bốn", "Bảy"],
    ["Năm", "Bảy"],
    [],
    ["Năm", "Sáu"],
    ["Bốn"],
  ][scenario];
  const expected: Expected = {
    name: person,
    title: title(i),
    score: [10, 6.67, 0, 0, 3.33, 6.67][scenario],
    maxScore: 10,
    correctCount: [2, 1, 0, 0, 1, 1][scenario],
    wrongCount: [0, 1, 2, 0, 1, 0][scenario],
    unansweredCount: [0, 0, 0, 2, 0, 1][scenario],
    status: "submitted",
  };
  if (options.offline) await p.context().setOffline(true);
  if (options.reload) await radio(p, "Năm").check();
  for (const choice of answers) await radio(p, choice).check();
  if (options.offline) {
    await expect(p.getByRole("status").filter({ hasText: /Đang chờ đồng bộ|Mất kết nối với máy chủ/ })).toBeVisible();
    await p.context().setOffline(false);
  }
  if (options.reload || options.offline || options.expire) {
    await expect(p.getByText("Đã đồng bộ")).toBeVisible();
    await expect(p.locator(".exam-clock")).not.toHaveText(clock);
    await p.reload();
    for (const choice of answers) await expect(radio(p, choice)).toBeChecked();
  }
  const result = p.waitForResponse(
    (r) => new URL(r.url()).pathname.endsWith("/result"),
    { timeout: options.expire ? 80000 : 15000 },
  );
  if (!options.expire) {
    await button(p, "Nộp bài").click();
    if (options.double)
      await button(p, "Xác nhận").evaluate((el: HTMLButtonElement) => {
        el.click();
        el.click();
      });
    else await button(p, "Xác nhận").click();
  }
  await expect(p).toHaveURL(/\/result\//, {
    timeout: options.expire ? 75000 : 12000,
  });
  const data = await (await result).json();
  if (i === 6) {
    expect(data.score).toBeUndefined();
    await expect(p.getByText("Bài làm đã được ghi nhận")).toBeVisible();
  } else {
    expect(data).toMatchObject(expectedWithoutStatus(expected));
    await expect(
      p.getByRole("heading", {
        name: expected.score + " / 10 điểm",
        exact: true,
      }),
    ).toBeVisible();
  }
  return { expected, url: p.url() };
}
function expectedWithoutStatus({ status, ...rest }: Expected) {
  return rest;
}

test("Liên kết hai giáo viên, năm học sinh và năm khách với 20 lượt thi", async ({
  user,
  sandbox,
}, info) => {
  test.setTimeout(600000);
  console.log("Run", run);
  const teacher = (await user("GV1", "teacher")).page;
  const other = (await user("GV2", "teacher")).page;
  const classes = [];
  for (let i = 1; i <= 3; i++) classes.push(await createRoom(teacher, i));
  const enroll = async (i: number) => {
    const a = await user("HS" + String(i).padStart(2, "0"));
    await a.page.goto("/app/classes");
    await a.page.getByLabel("Mã tham gia").fill(classes[0].code);
    await button(a.page, "Tham gia").click();
    await link(a.page, room(1)).click();
    await expect(a.page.locator("main h1")).toHaveText(room(1));
    return a;
  };
  const pair = await Promise.all([enroll(1), enroll(2)]);
  console.log("Enrolled A/B");
  const exams = [];
  for (let i = 1; i <= 6; i++) {
    exams.push(await createExam(teacher, i));
    console.log("Published", i);
  }
  const blocked = response(other, new URL(exams[0].url).pathname.slice(4));
  await other.goto(exams[0].url);
  expect((await blocked).status()).toBe(403);
  await expect(other.getByRole("alert")).toBeVisible();
  await other.context().close();
  const expected: Expected[] = [];
  const take = async (a: (typeof pair)[number], i: number) => {
    const p = a.page;
    if (i === 2) await p.setViewportSize({ width: 390, height: 844 });
    await p.goto(classes[0].url);
    await expect(link(p, title(1))).toBeVisible();
    await expect(link(p, title(2))).toBeVisible();
    const first = await sit(p, a.name, exams[0].url, 1, (i - 1) % 6, {
      reload: i === 1,
      offline: i === 2,
      double: i === 3,
    });
    expected.push(first.expected);
    if (i === 2)
      await p.screenshot({
        path: info.outputPath("student-result-mobile.png"),
        fullPage: true,
      });
    const second = await sit(p, a.name, exams[1].url, 2, i % 6);
    expected.push(second.expected);
    if (i <= 5)
      expected.push(
        (await sit(p, a.name, exams[0].url, 1, (i + 1) % 6)).expected,
      );
    if (i === 1) {
      await p.goto(exams[1].url);
      const rejected = response(p, "/start", "POST");
      await button(p, "Bắt đầu / tiếp tục").click();
      expect((await rejected).status()).toBe(409);
      await p.goto("/app/history");
      await expect(link(p, title(2)).first()).toBeVisible();
      await p.goto("/app/statistics");
      await expect(p).toHaveURL(/\/app$/);
    }
    return first.url;
  };
  const [first] = await Promise.all(pair.map((a, j) => take(a, j + 1)));
  const denied = response(pair[1].page, "/result");
  await pair[1].page.goto(first);
  expect([403, 404]).toContain((await denied).status());
  await Promise.all(pair.map((a) => a.ctx.close()));
  console.log("First pair graded");
  for (let i = 3; i <= 5; i += 2) {
    await Promise.all(
      [i, i + 1]
        .filter((n) => n <= 5)
        .map(async (n) => {
          const a = await enroll(n);
          await take(a, n);
          await a.ctx.close();
        }),
    );
    console.log("Students", i + 1);
  }
  const guest = await user("Khach1", "guest");
  const g = guest.page;
  await g.goto("/");
  await expect(link(g, "Đăng nhập")).toBeVisible();
  await g.goto("/app/statistics");
  await expect(g).toHaveURL(/login$/);
  await g.goto(exams[0].url);
  await expect(g).toHaveURL(/login$/);
  for (const e of [exams[3], exams[4]]) {
    await g.goto(e.join);
    await expect(g.locator(".join-availability")).toContainText(
      e === exams[3] ? "Đề thi chưa mở" : "Đề thi đã đóng",
    );
    await expect(button(g, "Bắt đầu làm bài")).toHaveCount(0);
    await g.screenshot({
      path: info.outputPath(
        e === exams[3] ? "guest-upcoming.png" : "guest-closed.png",
      ),
      fullPage: true,
    });
  }
  const timed = sit(g, guest.name, exams[2].join, 3, 0, { expire: true });
  const rest = async () => {
    for (let i = 2; i <= 5; i++) {
      const a = await user("Khach" + i, "guest");
      const exam = i === 5 ? 6 : 3;
      expected.push(
        (await sit(a.page, a.name, exams[exam - 1].join, exam, i)).expected,
      );
      await a.ctx.close();
    }
  };
  const [end] = await Promise.all([timed, rest()]);
  expected.push(end.expected);
  console.log("Guest deadline verified");
  expect(expected).toHaveLength(20);
  const db = await sandbox.snapshot();
  const rows = db.rows.filter((r: Expected) => r.title.startsWith(run));
  expect(rows).toHaveLength(20);
  const sorted = (items: any[]) =>
    items
      .map(
        ({
          name,
          title,
          score,
          maxScore,
          correctCount,
          wrongCount,
          unansweredCount,
          status,
        }) =>
          JSON.stringify([
            name,
            title,
            score,
            maxScore,
            correctCount,
            wrongCount,
            unansweredCount,
            status,
          ]),
      )
      .sort();
  expect(sorted(rows)).toEqual(sorted(expected));
  const report = response(teacher, "/statistics/teacher");
  await teacher.goto("/app");
  const stats = await (await report).json();
  expect(stats).toMatchObject({
    count: 20,
    graded: 20,
    completed: 20,
    completion: 100,
    classes: 3,
    students: 5,
    exams: 6,
  });
  const avg = expected.reduce((s, x) => s + x.score, 0) / 20;
  expect(stats.average).toBeCloseTo(avg, 5);
  expect(stats.timeline.reduce((s: number, x: any) => s + x.count, 0)).toBe(20);
  for (let i = 0; i < 5; i++)
    expect(stats.distribution.find((b: any) => b._id === i)?.count || 0).toBe(
      expected.filter((e) => Math.min(4, Math.floor(e.score / 2)) === i).length,
    );
  await expect(teacher.locator(".metrics .sr-only")).toHaveText([
    "3",
    "5",
    "6",
    "20",
    avg.toFixed(2),
    "100%",
  ]);
  await teacher.screenshot({
    path: info.outputPath("dashboard.png"),
    fullPage: true,
    animations: "disabled",
  });
  const api = response(teacher, "/results");
  await teacher.goto("/app/results");
  const data = await (await api).json();
  expect(data.total).toBe(20);
  const extract = (list: any[]) =>
    list.map((r) => [r.name, r.title, r.score, r.maxScore].join("|")).sort();
  await expect(teacher.locator(".results tbody tr")).toHaveCount(20);
  const download = teacher.waitForEvent("download");
  await button(teacher, "Xuất Excel").click();
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(await (await download).path());
  const excel = wb.worksheets[0]
    .getSheetValues()
    .slice(2)
    .map((r: any) => [r[1], r[2], r[4], r[5]].join("|"))
    .sort();
  expect(excel).toEqual(extract(expected));
  expect(extract(data.items)).toEqual(excel);
  await teacher.getByPlaceholder("Tìm theo họ tên").fill(pair[0].name);
  await teacher.locator("[name=examId]").selectOption({ label: title(2) });
  await teacher.locator("[name=classId]").selectOption({ label: room(1) });
  await button(teacher, "Lọc").click();
  await expect(teacher.locator(".results tbody tr")).toHaveCount(1);
  await expect(teacher.locator(".results .score")).toHaveText("6.67 / 10");
  await info.attach("reconciliation", {
    body: JSON.stringify({
      run,
      dbRows: rows.length,
      excelRows: excel.length,
      average: avg,
      distribution: stats.distribution,
      completion: stats.completion,
    }),
    contentType: "application/json",
  });
  console.log("Verified", run, rows.length, excel.length, avg);
});
