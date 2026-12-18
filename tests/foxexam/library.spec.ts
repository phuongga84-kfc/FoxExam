import { test, expect, button, field, link, name, response } from "./fixture";
test("Thư viện, quyền tham gia, di chuyển, thùng rác và thống kê", async ({
  user,
}, info) => {
  const { page: p } = await user("library", "teacher");
  await p.goto("/app/exams");
  await button(p, "Tạo thư mục").click();
  await field(p, "Tên thư mục").fill(name("Folder"));
  await p
    .getByRole("dialog")
    .getByRole("button", { name: "Tạo thư mục", exact: true })
    .click();
  await expect(button(p, name("Folder"))).toBeVisible();
  await link(p, "Tạo bộ câu hỏi").click();
  await p
    .getByRole("textbox", { name: "Văn bản bộ câu hỏi" })
    .fill("Câu 1. " + name("Câu thử") + "\n*A. Một\nB. Hai");
  await button(p, "Tiếp tục").click();
  await field(p, "Tên bộ câu hỏi").fill(name("Library"));
  await button(p, "Tiếp tục").click();
  await p.getByLabel("Ai được phép làm?").selectOption("public");
  await p.screenshot({
    path: info.outputPath("permissions.png"),
    fullPage: true,
  });
  const allow = p.getByLabel("Cho phép khách");
  await expect.soft(allow).toBeVisible({ timeout: 1500 });
  if (await allow.isVisible()) await allow.uncheck();
  await button(p, "Lưu bản nháp").click();
  const orig = p.getByRole("heading", { name: name("Library"), exact: true });
  await expect(orig).toBeVisible();
  await p.locator(".more-exam summary").click();
  await button(p, "Nhân bản").click();
  const copied = name("Library") + " (bản sao)";
  await expect(p.locator("main h1")).toHaveText(copied);
  await link(p, "Chỉnh sửa").click();
  await button(p, "Tiếp tục").click();
  await field(p, "Tên bộ câu hỏi").fill(name("Copy"));
  await button(p, "Tiếp tục").click();
  await button(p, "Lưu thay đổi").click();
  await expect(p.locator("main h1")).toHaveText(name("Copy"));
  await p.goto("/app/exams");
  await field(p, "Chọn " + name("Library")).check();
  await p.getByLabel("Chuyển tới").selectOption({ label: name("Folder") });
  await button(p, "Chuyển 1 đề").click();
  await expect(link(p, name("Library"))).toHaveCount(0);
  await button(p, name("Folder")).click();
  await link(p, name("Library")).click();
  await button(p, "Xuất bản").click();
  await button(p, "Xác nhận").click();
  const join = await link(p, "Liên kết tham gia").getAttribute("href");
  const { page: g } = await user("required", "guest");
  await g.goto(join!);
  await expect
    .soft(link(g, "Đăng nhập để luyện tập"))
    .toBeVisible({ timeout: 2000 });
  await p.goto("/app/exams");
  await link(p, name("Copy")).click();
  await p.locator(".more-exam summary").click();
  await button(p, "Xóa bộ câu hỏi").click();
  await button(p, "Xác nhận").click();
  await expect(p).toHaveURL(/app\/exams$/);
  const stats = response(p, "/statistics/teacher");
  await p.goto("/app");
  const data = await (await stats).json();
  await p.screenshot({
    path: info.outputPath("dashboard-trash.png"),
    fullPage: true,
    animations: "disabled",
  });
  expect.soft(data.exams).toBe(1);
  expect
    .soft(data.recentExams.map((e: any) => e.title))
    .toEqual([name("Library")]);
  await p.goto("/app/exams");
  await button(p, "Thùng rác").click();
  await link(p, name("Copy")).click();
  await button(p, "Khôi phục").click();
  await expect(button(p, "Xuất bản")).toBeVisible();
});
