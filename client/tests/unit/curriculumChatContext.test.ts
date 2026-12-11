import {
  detectVkuProgramSlug,
  getPendingCurriculumQuestion,
  getSelectedVkuProgramSlug,
  isVkuProgramClarification,
} from "@/modules/advisor/services/curriculumChatContext";

describe("VKU chat clarification context", () => {
  it("recognizes a single program selected in Vietnamese", () => {
    expect(detectVkuProgramSlug("Công Nghệ Thông Tin")).toBe("CNTT");
    expect(detectVkuProgramSlug("Mình chọn CNTT khóa 23")).toBe("CNTT");
    expect(detectVkuProgramSlug("CNTT hay ATTT?")).toBeUndefined();
  });

  it("carries only the question awaiting a program choice", () => {
    const messages = [
      { role: "user" as const, content: "Khóa 23 có bao nhiêu học phần?" },
      { role: "assistant" as const, content: "Để tra đúng CTĐT, hãy cho mình biết chương trình VKU bạn muốn hỏi." },
    ];

    expect(isVkuProgramClarification(messages[1].content)).toBe(true);
    expect(getPendingCurriculumQuestion(messages)).toBe("Khóa 23 có bao nhiêu học phần?");
  });

  it("remembers the selected program from the current session history", () => {
    const messages = [
      { role: "user" as const, content: "Khóa 23 có bao nhiêu học phần?" },
      { role: "assistant" as const, content: "Để tra đúng CTĐT, hãy cho mình biết chương trình VKU bạn muốn hỏi." },
      { role: "user" as const, content: "Công Nghệ Thông Tin" },
      { role: "assistant" as const, content: "Chưa tìm thấy nguồn CTĐT đã duyệt." },
      { role: "user" as const, content: "Còn điều kiện tiên quyết thì sao?" },
    ];

    expect(getSelectedVkuProgramSlug(messages)).toBe("CNTT");
    expect(getPendingCurriculumQuestion(messages)).toBeUndefined();
  });
});
