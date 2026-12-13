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
  const health = await page.request.get("/api/health");
  expect((await health.json()).capabilities.essayQuestions).toBe(true);
  await page.route(
    "**/api/exams",
    (route) =>
      route.fulfill({
        status: 400,
        json: {
          message:
            "Dữ liệu chưa hợp lệ: questions.3.type Invalid enum value. Expected 'single' | 'multiple' | 'boolean' | 'short', received 'essay'",
        },
      }),
    { times: 1 },
  );
  await page.getByRole("button", { name: "Lưu bản nháp" }).click();
  await expect(
    page
      .getByRole("main").getByRole("alert")
      .filter({ hasText: "API đang kết nối chưa hỗ trợ câu tự luận" }),
  ).toBeVisible();
  await expect(page.getByLabel("Tên đề thi")).toHaveValue("Tự luận đại số");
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
    await page.reload();
    await page.getByRole("button", { name: "Chấm tự luận (1)" }).click();
    await expect(
      page.getByRole("link", { name: /Tự luận student/ }),
    ).toBeVisible();
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({
      fullPage: true,
      path: "reports/phase2/after-detail.png",
    });
    await page.getByRole("link", { name: /Tự luận student/ }).click();
    await expect(page.locator(".image-preview img")).toHaveCount(2);
    for (const width of [1920, 1366, 768, 390, 360]) {
      await page.setViewportSize({
        width,
        height:
          width === 1920
            ? 1080
            : width === 1366
              ? 768
              : width === 768
                ? 1024
                : width === 390
                  ? 844
                  : 800,
      });
      for (const colorScheme of ["light", "dark"] as const) {
        await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
        await expect(page.getByLabel("Điểm giáo viên")).toBeVisible();
        await page.evaluate(() => window.scrollTo(0, 0));
        await page.screenshot({
          fullPage: true,
          path: "reports/phase2/review-" + width + "-" + colorScheme + ".png",
        });
        expect
          .soft(await page.evaluate(() => document.documentElement.scrollWidth))
          .toBeLessThanOrEqual(width);
      }
    }
    await page.setViewportSize({ width: 1366, height: 768 });
    const field = page.getByLabel("Điểm giáo viên");
    for (const invalid of ["-1", "2"]) {
      await field.fill(invalid);

      expect(
        await field.evaluate(
          (input) => !(input as HTMLInputElement).validity.valid,
        ),
      ).toBe(true);
    }
    const comment = page.getByRole("textbox", {
      name: "Nhận xét",
      exact: true,
    });
    await comment.fill("Ghi chú nháp");
    await expect(page.getByText("Đã tự lưu nhận xét")).toBeVisible();
    const studentView = await learner.request.get(
      "/api/attempts/" + run + "/result",
      { headers: student },
    );
    expect(studentView.ok()).toBeTruthy();
    expect(await studentView.text()).not.toContain("Ghi chú nháp");
    await page.reload();
    await expect(comment).toHaveValue("Ghi chú nháp");
    await page.getByLabel("Điểm giáo viên").fill("1");
    await page
      .getByRole("textbox", { name: "Nhận xét", exact: true })
      .fill("Lập luận rõ.");
    const dismissed = page
      .waitForEvent("dialog", { timeout: 8000 })
      .then(async (d) => {
        const message = d.message();
        await d.dismiss();
        expect(message).toContain("nhận xét");
      });
    await page
      .getByRole("button", { name: "Nội dung đề", exact: true })
      .click();
    await dismissed;
    await expect(
      page.getByRole("textbox", { name: "Nhận xét", exact: true }),
    ).toHaveValue("Lập luận rõ.");
    await expect(page.getByText("Đã tự lưu nhận xét")).toBeVisible();
    page.once("dialog", (d) => d.accept());
    await page.getByRole("button", { name: "Xác nhận điểm" }).click();
    await expect(page.getByText("Lịch sử chấm")).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Chấm tự luận (0)" }),
    ).toBeVisible();
    const other = await browser.newContext({ baseURL });
    try {
      const second = await other.newPage(),
        secondAuth = await register(second, "student", "-next");
      const opened = await second.request.post(
        "/api/exams/" + examId + "/start",
        { headers: secondAuth, data: {} },
      );
      expect(opened.ok()).toBeTruthy();
      const nextId = (await opened.json())._id;
      await second.goto("/attempt/" + nextId);
      await second.getByLabel("Bài làm tự luận").fill("Lời giải thứ hai");
      await second
        .getByRole("button", { name: "Nộp bài", exact: true })
        .click();
      await second.getByRole("button", { name: "Xác nhận" }).click();
      await expect(second.getByText(/Chờ giáo viên chấm/)).toBeVisible();
      const room = await page.request.post("/api/classes", {
        headers: teacher,
        data: { name: "FOXTEST Lớp lọc" },
      });
      expect(room.ok()).toBeTruthy();
      const classId = (await room.json())._id;
      await page.reload();
      const filter = page.getByRole("combobox", { name: "Lớp", exact: true });
      await filter.selectOption(classId);
      await page.getByRole("button", { name: "Lọc", exact: true }).click();
      await expect(page).toHaveURL(new RegExp("classId=" + classId));
      const noMatch = page
        .waitForEvent("dialog", { timeout: 12000 })
        .then(async (dialog) => {
          const feedback = dialog.message();
          await dialog.accept();
          expect(feedback).toContain("Không còn bài");
        });
      await page.getByRole("button", { name: "Bài chờ tiếp theo" }).click();
      await noMatch;
      await filter.selectOption("");
      await page.getByRole("button", { name: "Lọc", exact: true }).click();
      await page.getByRole("button", { name: "Bài chờ tiếp theo" }).click();
      await expect(page).toHaveURL(new RegExp("grading=" + nextId));
      await expect(page.getByText("Lời giải thứ hai")).toBeVisible();
    } finally {
      await other.close();
    }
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

test("định dạng, tự lưu, khôi phục và ngăn ghi đè bản nháp", async ({
  page,
}) => {
  const teacher = await register(page, "teacher", "-autosave");
  await page.goto("/app/exams/new");
  const field = page.getByRole("textbox", { name: "Nội dung", exact: true });
  await field.fill("Đại số");
  await field.selectText();
  await page.getByRole("button", { name: "In đậm · Nội dung" }).click();
  await expect(page.locator(".author-edit :is(strong,b)")).toHaveText("Đại số");
  await expect(page.getByText("Đã tự lưu trên máy chủ")).toBeVisible({
    timeout: 10000,
  });
  const stale = await page.request.put("/api/author-drafts/new", {
    headers: teacher,
    data: { revision: null, snapshot: "{}" },
  });
  expect(stale.status()).toBe(409);
  await page.screenshot({
    path:
      "reports/phase2/author-" +
      page.context().browser()!.browserType().name() +
      ".png",
    fullPage: true,
  });
  page.once("dialog", (d) => d.accept());
  await page.reload();
  await page.getByRole("button", { name: "Khôi phục bản tự lưu" }).click();
  await expect(field.locator("strong")).toHaveText("Đại số");
  await page
    .getByRole("textbox", { name: "Văn bản đề thi" })
    .fill("Câu 1. ⟦b:Đại số⟧\n*A. 4\nB. 5");
  await page.getByRole("button", { name: "Tiếp tục" }).click();
  await page.getByLabel("Tên đề thi").fill("FOXTEST Đại số");
  await page.getByLabel("Môn học").fill("Toán");
  await expect(page.getByText("Đã tự lưu trên máy chủ")).toBeVisible();
  page.once("dialog", (d) => d.accept());
  await page.reload();
  await page.getByRole("button", { name: "Khôi phục bản tự lưu" }).click();
  await expect(page.getByLabel("Tên đề thi")).toHaveValue("FOXTEST Đại số");
  await expect(page.getByLabel("Môn học")).toHaveValue("Toán");
});
