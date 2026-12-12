import sharp from "sharp";
import { test, expect, type Page } from "@playwright/test";
async function register(page: Page, role: "student" | "teacher", suffix = "") {
  const email = role + suffix + "-essay@example.test",
    password = "fox-test-password";
  const registered = await page.request.post("/api/auth/register", {
    data: {
      role,
      email,
      password,
      confirmPassword: password,
      fullName: "Tự luận " + role,
    },
  });
  expect(registered.status()).toBe(201);
  const login = await page.request.post("/api/auth/login", {
    data: { email, password },
  });
  return { Authorization: "Bearer " + (await login.json()).accessToken };
}
test("công thức trong đề tự luận, nộp bài, duyệt và lịch sử", async ({
  page,
  browser,
  baseURL,
}) => {
  const teacher = await register(page, "teacher");
  await page.goto("/app/exams/new");
  await page
    .getByRole("combobox", { name: "Loại câu", exact: true })
    .selectOption("essay");
  await page.getByLabel("Nội dung", { exact: true }).fill("Giải thích ");
  await page
    .getByRole("button", { name: "Chèn công thức", exact: true })
    .first()
    .click();
  await page.getByRole("dialog").getByLabel("Mã LaTeX").fill("x^2");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Chèn", exact: true })
    .click();
  await expect(page.locator(".content-preview .katex").first()).toBeVisible();
  await page.getByLabel("Cho phép học sinh đính kèm ảnh").check();
  const image = {
    name: "cong-thuc.png",
    mimeType: "image/png",
    buffer: await sharp({
      create: { width: 24, height: 20, channels: 3, background: "white" },
    })
      .png()
      .toBuffer(),
  };
  await page.getByLabel("Chèn ảnh").first().setInputFiles(image);
  await expect(page.locator(".content-preview img").first()).toBeVisible();
  await page.getByLabel("Đáp án tham khảo").fill("Lập luận đại số");
  await page.getByRole("button", { name: "Tiếp tục" }).click();
  await page.getByLabel("Tên đề thi").fill("Tự luận đại số");
  await page.getByRole("button", { name: "Tiếp tục" }).click();
  await expect(
    page.getByRole("radio", { name: "Giáo viên chấm" }),
  ).toBeChecked();
  await page.getByLabel("Ai được phép làm?").selectOption("public");
  await page.getByRole("button", { name: "Lưu bản nháp" }).click();
  await page.getByRole("button", { name: "Xuất bản" }).click();
  await page.getByRole("button", { name: "Xác nhận" }).click();
  const examId = new URL(page.url()).pathname.split("/").pop()!;
  const ctx = await browser.newContext({
    baseURL,
    viewport: { width: 390, height: 844 },
  });
  try {
    const learner = await ctx.newPage(),
      student = await register(learner, "student");
    const start = await learner.request.post(
      "/api/exams/" + examId + "/start",
      { headers: student, data: {} },
    );
    expect(start.ok()).toBeTruthy();
    const run = (await start.json())._id;
    await learner.goto("/attempt/" + run);
    await expect(learner.locator(".exam-question h2 .katex")).toBeVisible();
    await learner.getByLabel("Bài làm tự luận").fill("Diện tích là $x^2$.");
    await learner.getByLabel("Chèn ảnh").setInputFiles(image);
    await expect(
      learner.locator(".content-preview .image-preview img"),
    ).toBeVisible();
    await learner.locator(".content-preview .image-preview").click();
    await expect(
      learner.getByRole("dialog").getByAltText("Hình phóng to"),
    ).toBeVisible();
    await learner
      .getByRole("dialog")
      .getByRole("button", { name: "Đóng" })
      .click();
    await learner.getByRole("button", { name: "Nộp bài", exact: true }).click();
    await learner.getByRole("button", { name: "Xác nhận" }).click();
    await expect(learner.getByText(/Chờ giáo viên chấm/)).toBeVisible();
    await page.goto("/app/essays");
    await page.getByRole("link", { name: /Tự luận đại số/ }).click();
    await expect(page.locator(".image-preview img")).toHaveCount(2);
    await page.getByLabel("Điểm giáo viên").fill("1");
    await page.getByLabel("Nhận xét", { exact: true }).fill("Lập luận rõ.");
    page.once("dialog", (d) => d.accept());
    await page.getByRole("button", { name: "Xác nhận điểm" }).click();
    await expect(page.getByText("Lịch sử chấm")).toBeVisible();
    await learner.bringToFront();
    await expect(learner.getByText("Điểm chính thức")).toBeVisible({
      timeout: 15000,
    });
    await expect(learner.getByText(/Lập luận rõ/)).toBeVisible();
    await learner.goto("/app/history");
    await learner.getByRole("link", { name: "Tự luận đại số" }).click();
    await expect(learner.getByText(/Lập luận rõ/)).toBeVisible();
    await learner.goto("/app/analytics");
    await expect(
      learner.getByRole("heading", { name: "Phân tích học tập" }),
    ).toBeVisible();
    expect(
      (await page.request.get("/api/essays/" + run, { headers: teacher })).ok(),
    ).toBeTruthy();
  } finally {
    await ctx.close();
  }
});

test("Gemini tự chốt điểm sau khi nộp, không cần giáo viên duyệt", async ({
  page,
  browser,
  baseURL,
}) => {
  await register(page, "teacher", "auto");
  await page.goto("/app/exams/new");
  await page.getByRole("combobox", { name: "Loại câu" }).selectOption("essay");
  await page
    .getByLabel("Nội dung", { exact: true })
    .fill("Giải thích công thức diện tích hình vuông");
  await page.getByRole("button", { name: "Tiếp tục" }).click();
  await page.getByLabel("Tên đề thi").fill("Tự động chấm");
  await page.getByRole("button", { name: "Tiếp tục" }).click();
  await page.getByRole("radio", { name: "Gemini chấm tự động" }).check();
  await page.getByLabel("Ai được phép làm?").selectOption("public");
  await page.getByRole("button", { name: "Lưu bản nháp" }).click();
  await page.getByRole("button", { name: "Xuất bản" }).click();
  await page.getByRole("button", { name: "Xác nhận" }).click();
  await expect(page.getByText("Đang diễn ra", { exact: true })).toBeVisible();
  const examId = new URL(page.url()).pathname.split("/").pop();
  const ctx = await browser.newContext({ baseURL });
  try {
    const student = await ctx.newPage(),
      headers = await register(student, "student", "auto");
    const start = await student.request.post(
      "/api/exams/" + examId + "/start",
      { headers, data: {} },
    );
    await student.goto("/attempt/" + (await start.json())._id);
    await student
      .getByLabel("Bài làm tự luận")
      .fill("Hai cạnh đều bằng a nên diện tích là a².");
    await student.getByRole("button", { name: "Nộp bài", exact: true }).click();
    await student.getByRole("button", { name: "Xác nhận" }).click();
    await expect(student.getByText("Điểm chính thức")).toBeVisible({
      timeout: 15000,
    });
    await expect(student.getByText(/Gemini đã chấm/)).toContainText(
      "Đủ ý theo thang điểm",
    );
    await expect(
      student.getByRole("heading", { name: "10 / 10 điểm" }),
    ).toBeVisible();
  } finally {
    await ctx.close();
  }
});
