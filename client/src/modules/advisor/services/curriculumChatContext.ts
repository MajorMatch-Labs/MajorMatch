export interface ChatContextMessage {
  role: "user" | "assistant";
  content: string;
}

const PROGRAM_ALIASES: Record<string, string[]> = {
  ATTT: ["an toàn thông tin", "attt"],
  CNKTMT: ["công nghệ kỹ thuật máy tính", "cnktmt"],
  CNTT: ["công nghệ thông tin", "cntt"],
  CNTrT: ["công nghệ truyền thông", "cntrt"],
  FINTECH: ["fintech", "công nghệ tài chính"],
  Marketing: ["marketing"],
  QTKD: ["quản trị kinh doanh", "qtkd"],
  TTNT: ["trí tuệ nhân tạo", "ttnt"],
};

const normalize = (value: string) => value
  .toLocaleLowerCase("vi")
  .normalize("NFD")
  .replace(/[\u0300-\u036f]/g, "")
  .replace(/đ/g, "d")
  .replace(/[^a-z0-9]+/g, " ")
  .trim()
  .replace(/\s+/g, " ");

export function detectVkuProgramSlug(message: string): string | undefined {
  const normalizedMessage = ` ${normalize(message)} `;
  const matches = Object.entries(PROGRAM_ALIASES)
    .filter(([, aliases]) => aliases.some((alias) => normalizedMessage.includes(` ${normalize(alias)} `)))
    .map(([slug]) => slug);
  return matches.length === 1 ? matches[0] : undefined;
}

export function isVkuProgramClarification(content: string): boolean {
  const normalized = normalize(content);
  return normalized.includes("chuong trinh vku ban muon hoi")
    || normalized.includes("hay cho minh biet chuong trinh vku")
    || normalized.includes("chua nhan dien duoc chuong trinh vku ban vua chon");
}

export function getPendingCurriculumQuestion(messages: ChatContextMessage[]): string | undefined {
  const lastMessage = messages[messages.length - 1];
  if (!lastMessage || lastMessage.role !== "assistant" || !isVkuProgramClarification(lastMessage.content)) {
    return undefined;
  }

  let initialClarificationIndex = -1;
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index];
    if (message.role === "assistant" && normalize(message.content).includes("de tra dung ctdt")) {
      initialClarificationIndex = index;
      break;
    }
  }
  if (initialClarificationIndex < 0) return undefined;

  for (let index = initialClarificationIndex - 1; index >= 0; index -= 1) {
    const message = messages[index];
    if (message.role === "user" && message.content.trim()) {
      return message.content.trim().slice(0, 1200);
    }
  }
  return undefined;
}

export function getSelectedVkuProgramSlug(messages: ChatContextMessage[]): string | undefined {
  let awaitingSelection = false;
  let selectedSlug: string | undefined;

  for (const message of messages) {
    if (message.role === "assistant") {
      awaitingSelection = isVkuProgramClarification(message.content);
      if (awaitingSelection) selectedSlug = undefined;
      continue;
    }

    if (awaitingSelection) {
      selectedSlug = detectVkuProgramSlug(message.content);
      awaitingSelection = false;
    }
  }

  return selectedSlug;
}
