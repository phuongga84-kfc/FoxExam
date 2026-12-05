import { expect, test } from "@playwright/test";
import {
  formatQuestions,
  parseQuestions,
} from "../frontend/src/components/questionText";
test("nhập kiểu cũ, giữ trọng số và lời giải khi đổi thứ tự", () => {
  const items = parseQuestions(
    "Chọn số chẵn\n*2\n3\n*4\n\nCâu 2. Gấp đôi 3?\n*6\n9",
  );
  expect(items.map((q) => q.type)).toEqual(["multiple", "single"]);
  items[0].points = 2.5;
  items[0].explanation = "Dòng một\nCâu 2. Lời giải tiếp";
  items[1].options[1] = "* ký hiệu";
  const reversed = [items[1], items[0]];
  expect(parseQuestions(formatQuestions(reversed))).toEqual(reversed);
  expect(() => parseQuestions("Câu 1. Thử\n*A. Một\nC. Ba")).toThrow("dòng 3");
});

test("cú pháp bốn ý và đáp án ngắn giữ điểm sau khi đồng bộ",()=>{
 const source=["Câu 1. Đánh giá","a) Một [Sai]","b) Hai [Sai]","c) Ba [Sai]","d) Bốn [Sai]","Lời giải: Bốn ý sai.","Câu 2. Một nửa","Đáp án: 1/2 | một nửa"].join("\n");
 const q=parseQuestions(source);expect(q.map(v=>v.type)).toEqual(["boolean","short"]);expect(q[1].points).toBe(.5);
 q[0].scale=[0,.2,.3,.6,1];q[1].points=1;
 expect(parseQuestions(formatQuestions(q))).toEqual(q);
 expect(()=>parseQuestions(source.replace("a) Một [Sai]","a) Một"))).toThrow("dòng 2");
 expect(()=>parseQuestions(source.replace("b) Hai [Sai]","B. Hai"))).toThrow("dòng 3");
 expect(()=>parseQuestions(source.replace("d) Bốn [Sai]",""))).toThrow("bốn ý");
});
