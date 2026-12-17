import { consent } from "./consent";
import { test, expect, type BrowserContext } from "@playwright/test";
test("Smart Learning", async ({ browser, baseURL }) => {
  test.setTimeout(180000);
  const salt = Date.now();
  const context = () =>
    browser.newContext({ baseURL, viewport: { width: 390, height: 844 } });
  async function call(
    c: BrowserContext,
    url: string,
    data?: unknown,
    token = "",
  ) {
    const res = await c.request.fetch("/api" + url, {
      method: data ? "POST" : "GET",
      data,
      headers: token ? { Authorization: "Bearer " + token } : {},
    });
    expect(
      res.ok(),
      url + " " + (res.ok() ? "" : await res.text()),
    ).toBeTruthy();
    return res.json();
  }
  async function login(c: BrowserContext, role: string, i: number) {
    const email = role + i + salt + "@learn.test",
      password = "Test-password-123";
    await call(c, "/auth/register", {
      consent,
      role,
      email,
      fullName: "An Nguyễn " + i,
      password,
      confirmPassword: password,
    });
    return (await call(c, "/auth/login", { email, password })).accessToken;
  }
  const t = await context(),
    token = await login(t, "teacher", 1);
  const paper = {
    title: "Đại số • Ôn tập cuối kỳ",
    subject: "Toán",
    description: "",
    instructions: "",
    classIds: [],
    examType: "public",
    duration: 30,
    startAt: null,
    endAt: null,
    maxScore: 10,
    passScore: 5,
    settings: {
      mode: "practice",
      allowGuest: true,
      attemptLimit: 5,
      shuffleQuestions: false,
      shuffleAnswers: false,
      showScore: true,
      showCorrect: true,
      showExplanation: true,
      allowReview: true,
      retryWrong: true,
    },
    questions: Array.from({ length: 6 }, (_, i) => ({
      topic: "Phương trình",
      text: "Nghiệm của phương trình 2x + 1 = " + (7 + 2 * i) + " là gì?",
      type: "single",
      options: [3, 4, 5, 6].map((n) => "x = " + (n + i)),
      correct: [0],
      points: 1,
      explanation: "Trừ 1 rồi chia hai vế cho 2.",
    })),
  };
  const exam = await call(t, "/exams", paper, token);
  await call(t, "/exams/" + exam._id + "/publish", {}, token);
  const other = await context(),
    teacher = await login(other, "teacher", 2);
  const official = await call(
    other,
    "/exams",
    {
      ...paper,
      settings: { ...paper.settings, mode: "test", retryWrong: false },
    },
    teacher,
  );
  await call(other, "/exams/" + official._id + "/publish", {}, teacher);
  const hidden = await call(
    t,
    "/exams",
    {
      ...paper,
      questions: [
        paper.questions[0],
        {
          text: "Một nửa",
          type: "short",
          options: [],
          correct: [],
          accepted: ["1/2"],
          points: 1,
        },
        {
          text: "Đánh giá các ý",
          type: "boolean",
          options: ["a", "b", "c", "d"],
          correct: [0, 2],
          points: 1,
        },
        {
          text: "Chọn hai đáp án",
          type: "multiple",
          options: ["A", "B", "C"],
          correct: [0, 2],
          points: 1,
        },
      ],
      settings: {
        ...paper.settings,
        showCorrect: false,
        showExplanation: false,
      },
    },
    token,
  );
  await call(t, "/exams/" + hidden._id + "/publish", {}, token);
  console.log("Local practice", exam.code);
  for (let i = 0; i < 10; i++) {
    console.log("Context", i);
    const c = await context(),
      student = i >= 5,
      auth = student ? await login(c, "student", i) : "";
    const post = (url: string, data?: unknown) => call(c, url, data, auth);
    const smart = (url: string, data?: unknown) => post("/smart/" + url, data);
    if (!student)
      expect([401, 403]).toContain(
        (await c.request.get("/api/smart/profile")).status(),
      );
    if (student) await smart("settings", { goal: 5, rank: i === 5 });
    const run = (
      await post("/exams/" + exam._id + "/start", { consent, guestName: "An Nguyễn" })
    )._id;
    const path = "/attempts/" + run;
    if (i === 0 || i === 5) {
      const p = await c.newPage();
      p.setDefaultTimeout(9000);
      p.on("response", (r) => {
        if (r.status() >= 400) console.log(r.status(), r.url());
      });
      p.on("pageerror", (e) => console.log(e.message));
      const errors: string[] = [];
      p.on("pageerror", (e) => errors.push(e.message));
      await p.addInitScript(() => {
        const start = OscillatorNode.prototype.start;
        (window as any).tones = 0;
        OscillatorNode.prototype.start = function (when) {
          (window as any).tones++;
          start.call(this, when);
        };
      });
      await p.goto("/attempt/" + run);
      await p.getByRole("radio").first().waitFor();
      // Hold the first response until both feedback and the next question are visible.
      let release!: () => void;
      const gate = new Promise<void>((resolve) => {
        release = resolve;
      });
      if (student) {
        await p.route(
          "**/practice",
          async (route) => {
            await gate;
            await route.continue();
          },
          { times: 1 },
        );
      }
      const shot = async (name: string) => {
        await p.evaluate(() => {
          window.scrollTo(0, 0);
          return document.fonts.ready;
        });
        await p
          .locator(".toast")
          .first()
          .waitFor({ state: "hidden", timeout: 6000 });
        await p.waitForTimeout(450);
        expect(
          await p.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        ).toBeTruthy();
        await p.screenshot({
          path: "docs/smart/" + name + ".png",
          fullPage: true,
        });
      };
      if (!student) {
        await shot("02-practice");
        await expect(p.getByRole("img", { name: "Foxy" })).toBeVisible();
        await p.getByRole("button", { name: "Danh sách câu hỏi" }).click();
        await p.getByRole("button", { name: "Tiếp tục", exact: true }).click();
        await p.emulateMedia({ reducedMotion: "reduce" });
        await expect(p.locator(".chain strong")).toHaveCSS(
          "animation-name",
          "none",
        );
        await expect(p.getByText(/ XP/)).toHaveCount(0);
        await p.getByLabel("Tắt âm thanh").click();
        await expect(p.getByLabel("Bật âm thanh")).toBeVisible();
      }
      for (let j = 0; j < 6; j++) {
        await expect(
          p.getByText("Câu " + (j + 1), { exact: true }),
        ).toBeVisible();
        await p
          .getByRole("radio")
          .nth(j === 5 ? 1 : 0)
          .check();
        if (student && j === 0)
          await expect.poll(() => p.evaluate(() => (window as any).tones)).toBeGreaterThan(0);
        if (student && j === 0) await p.getByLabel("Đánh dấu câu hỏi").click();
        await p.getByRole("button", { name: "Kiểm tra", exact: true }).click();
        await expect(
          p.getByRole("heading", {
            name: j === 5 ? "Chưa chính xác" : "Chính xác!",
          }),
        ).toBeVisible();
        await expect(
          p.getByText("Combo " + (j === 5 ? 0 : j + 1), { exact: true }),
        ).toBeVisible();
        if (j === 0) {
          const tones = await p.evaluate(() => (window as any).tones);
          if (student) expect(tones).toBeGreaterThan(0);
          else expect(tones).toBe(0);
        }
        await expect(p.locator(".response")).toContainText("Trừ 1 rồi chia hai vế cho 2.");
        if (j === 2 || j === 4) {
          await expect(p.locator(".response .party i")).toHaveCount(22);
          await expect(p.locator(".chain small")).toHaveText("Kỷ lục " + (j + 1));
        }
        if (j === 2) {
          await expect
            .poll(async () => (await post(path)).checked.length)
            .toBe(3);
          await p.reload();
          await expect(p.getByText("Combo 3", { exact: true })).toBeVisible();
          if (!student)
            await expect(p.getByLabel("Bật âm thanh")).toBeVisible();
        }
        if (student && j === 4) await shot("03-feedback");
        await p
          .getByRole("button", {
            name: j === 5 ? "Hoàn thành" : "Câu tiếp theo",
            exact: true,
          })
          .click();
        if (student && j === 0) {
          await expect(p.getByText("Câu 2", { exact: true })).toBeVisible();
          release();
        }
      }
      await p.waitForURL("**/result/*");
      await expect(p.getByText("Hoàn thành luyện tập")).toBeVisible();
      await expect(p.getByRole("link", {name:"Luyện tập lại"})).toHaveAttribute("href", "/join/" + exam.code);
      if (student) {
        await expect(p.getByText(/XP trong lượt này/)).toBeVisible();
        await shot("04-summary");
        await p.goto("/app/smart");
        await expect(
          p.getByText("Mục tiêu hôm nay", { exact: true }),
        ).toBeVisible();
        await shot("05-mobile");
        await p.setViewportSize({ width: 1440, height: 960 });
        await shot("06-dashboard");
        await p.evaluate(() => document.documentElement.classList.add("dark"));
        await shot("14-dark");
        await p.evaluate(() =>
          document.documentElement.classList.remove("dark"),
        );
        await p
          .getByRole("button", { name: "Sổ tay", exact: true })
          .first()
          .click();
        await expect(p.getByText(/câu từ bài đã nộp/)).toBeVisible();
        await shot("07-notebook");
        await p.getByRole("button", { name: "Ôn câu này" }).first().click();
        await p.getByRole("radio").first().check();
        await p.getByRole("button", { name: "Kiểm tra", exact: true }).click();
        await expect(
          p.getByRole("button", { name: "Xem kết quả", exact: true }),
        ).toBeVisible();
        await shot("08-review");
        await p
          .getByRole("button", { name: "Xem kết quả", exact: true })
          .click();
        await p.getByRole("button", { name: "Chọn thử thách khác" }).click();
        await shot("13-modes");
        await p
          .getByRole("button", { name: "Thẻ nhớ", exact: true })
          .first()
          .click();
        await p.getByText("Tạo thẻ mới", { exact: true }).click();
        await p.getByLabel("Bộ thẻ", { exact: true }).last().fill("Anh văn");
        await p.getByLabel("Mặt trước", { exact: true }).fill("Welcome");
        await p.getByLabel("Mặt sau", { exact: true }).fill("Chào mừng");
        await p.getByRole("button", { name: "Lưu thẻ" }).click();
        await p.getByText("Tạo thẻ mới", { exact: true }).click();
        await p.getByRole("button", { name: "Lật thẻ" }).click();
        await expect(
          p.locator(".flip").getByText("Chào mừng", { exact: true }),
        ).toBeVisible();
        await shot("09-cards");
        await p.getByRole("button", { name: "Dễ", exact: true }).click();
        await p.getByRole("button", { name: "Huy hiệu", exact: true }).click();
        await shot("10-badges");
        await p.getByRole("button", { name: "Tiến bộ", exact: true }).click();
        await shot("11-analytics");
        await p.getByRole("button", { name: "Xếp hạng", exact: true }).click();
        await expect(p.getByText(/Foxy .*Bạn/)).toBeVisible();
        await shot("12-ranking");
        await p
          .getByRole("button", { name: "Sổ tay", exact: true })
          .first()
          .click();
        await expect(p.getByText(/câu từ bài đã nộp/)).toBeVisible();
        await p.addScriptTag({ path: require.resolve("axe-core/axe.min.js") });
        console.log(
          "axe notebook",
          await p.evaluate(async () =>
            (await (window as any).axe.run()).violations.map((x: any) => [
              x.id,
              x.nodes[0].target,
            ]),
          ),
        );
      }
      console.log(
        "timing",
        await p.evaluate(
          () => performance.getEntriesByType("navigation")[0].duration,
        ),
      );
      expect(errors).toEqual([]);
    } else {
      for (let j = 0; j < 6; j++) {
        const data = { action: "check", index: j, answer: [0] };
        await post(path + "/practice", data);
        await post(path + "/practice", data);
        await post(path + "/practice", { action: "next", index: j });
      }
    }
    const result = await post(path + "/result");
    expect(result.best).toBe(i === 0 || i === 5 ? 5 : 6);
    if (student) {
      const d = await smart("profile");
      expect(d.xp).toBe(i === 5 ? 115 : 150);
      expect(d.level).toBe(2);
      expect(d.current).toBe(1);
      expect(d.count).toBe(6);
      expect(
        d.rows.filter((b: any) => b.at && b.name === "Chuỗi đúng"),
      ).toHaveLength(1);
      if (i === 5) {
        expect(d.library.filter((x: any) => x.wrong)).toHaveLength(1);
        expect(d.library[0].memory.star).toBe(true);
        const ref = d.library[5].ref;
        await smart("memory", { ref, note: "Riêng tư", star: true });
        const card = await smart("cards", {
          ref,
          deck: "Toán",
          front: "Một",
          back: "Hai",
        });
        expect((await smart("cards/" + card._id, { rating: 3 })).days).toBe(7);
        for (const mode of [
          "mistakes",
          "speed",
          "survival",
          "random",
          "adaptive",
          "saved",
          "perfect",
          "infinite",
        ]) {
          console.log("Mode", mode);
          const g = await smart("sessions", { mode, count: 1 });
          const answered = await smart("sessions/" + g.id, {
            n: 0,
            answer: [0],
          });
          expect(answered.hits).toBe(1);
          if (mode === "infinite")
            await smart("sessions/" + g.id, { n: 1, stop: true });
        }
        const rated = await smart("memory", { ref, rating: 0 });
        expect(Date.parse(rated.due)).toBeGreaterThan(Date.now());
        expect((await smart("ranking")).some((x: any) => x.me)).toBeTruthy();
      } else {
        expect(d.cards).toHaveLength(0);
        expect(JSON.stringify(d)).not.toContain("Riêng tư");
      }
    }
    if (i === 9) {
      const game = await smart("sessions", { mode: "survival", lives: 3 });
      for (let n = 0; n < 3; n++) {
        const state = await smart("sessions/" + game.id, { n, answer: [1] });
        expect(state.lives).toBe(2 - n);
        expect(state.done).toBe(n === 2);
      }
      const restarted = await smart("sessions/" + game.id + "/restart", {});
      expect(restarted.lives).toBe(3);
      const due = await smart("sessions", { mode: "mistakes" });
      await call(t, "/exams/" + exam._id + "/unpublish", {}, token);
      expect((await smart("profile")).library).toHaveLength(0);
      expect(
        (
          await c.request.get("/api/smart/sessions/" + due.id, {
            headers: { Authorization: "Bearer " + auth },
          })
        ).status(),
      ).toBe(403);
      await call(t, "/exams/" + exam._id + "/publish", {}, token);
    }
    if (i === 0 || i === 5) {
      for (const item of [hidden, official]) {
        const url =
          "/attempts/" +
          (
            await post("/exams/" + item._id + "/start", {
              consent, guestName: "An Nguyễn",
            })
          )._id;
        const view = await post(url);
        expect(view.questions[0].grading).toBeUndefined();
        if (item === hidden) {
          const room = await c.newPage();
          room.setDefaultTimeout(8000);
          let resume!: () => void;
          const held = new Promise<void>((resolve) => {
            resume = resolve;
          });
          await room.route("**/practice", async (route) => {
            await held;
            await route.continue();
          });
          await room.goto(url.replace("/attempts/", "/attempt/"));
          try {
            for (let j = 0; j < 4; j++) {
              if (j === 0) await room.getByRole("radio").nth(1).check();
              if (j === 1) await room.getByLabel("Trả lời ngắn").fill("0,5");
              if (j === 2)
                for (const [k, name] of [
                  "Đúng",
                  "Sai",
                  "Đúng",
                  "Sai",
                ].entries())
                  await room
                    .locator(".truth-row")
                    .nth(k)
                    .getByRole("button", { name, exact: true })
                    .click();
              if (j === 3)
                for (const k of [2, 0])
                  await room.getByRole("checkbox").nth(k).check();
              await room
                .getByRole("button", { name: "Kiểm tra", exact: true })
                .click();
              await expect(
                room.getByRole("heading", {
                  name: j ? "Chính xác!" : "Chưa chính xác",
                }),
              ).toBeVisible();
              await expect(room.locator(".response")).not.toContainText(
                "Đáp án:",
              );
              if (j < 3)
                await room
                  .getByRole("button", { name: "Câu tiếp theo" })
                  .click();
            }
            expect((await post(url)).checked).toHaveLength(0);
          } finally {
            resume();
          }
          await room.getByRole("button", { name: "Hoàn thành" }).click();
          await room.waitForURL("**/result/*");
          expect((await post(url + "/result")).correctCount).toBe(3);
          await room.close();
          const f = await post(url + "/practice", {
            index: 0,
            action: "check",
            answer: [1],
          });
          expect(f.key).toEqual([]);
          expect(f.explanation).toBe("");
        } else {
          expect(view.questions[0].check).toBeUndefined();
          expect(view.practice).toBe(false);
          expect(view.combo).toBeUndefined();
        }
      }
    }
    await c.close();
  }
  await call(t, "/exams/" + exam._id + "/unpublish", {}, token);
  await t.close();
  await other.close();
});
