"use client";

import React, { useState, useRef, useEffect, useCallback, useMemo } from "react";
import {
  Send,
  Bot,
  User,
  Sparkles,
  Loader2,
  Square,
  ArrowDown,
  AlertTriangle,
  History,
  Plus,
  Clock,
  PanelLeftClose,
  PanelLeftOpen,
  X,
  Compass,
  Cpu,
  GraduationCap,
  MessageSquare,
  BookOpen,
  FolderGit2,
  Award,
  ChevronRight
} from "lucide-react";
import { useProfileStore } from "@/stores/useProfileStore";
import { useAuthStore } from "@/stores/useAuthStore";
import { SseStreamController } from "@/modules/advisor/services/sseStreamController";
import { ChatModelId, ChatModelStatus, ChatProgress, SseConnectionStatus } from "@/modules/advisor/types/sseTypes";
import { MarkdownMessage } from "@/modules/advisor/components/MarkdownMessage";
import { ApiService } from "@/services/api";
import {
  detectVkuProgramSlug,
  getPendingCurriculumQuestion,
  getSelectedVkuProgramSlug,
} from "@/modules/advisor/services/curriculumChatContext";

interface Message {
  role: "user" | "assistant";
  content: string;
  requestId?: number;
  progress?: ChatProgress[];
  elapsedMs?: number;
}

interface ChatSession {
  session_id: string;
  message_count: number;
  last_message: string;
  updated_at: string;
}

const CHAT_MODEL_LABELS: Record<ChatModelId, string> = {
  "qwen-base": "Qwen 2.5 7B gốc",
  "qwen-vku-qlora": "Qwen 2.5 7B fine-tune VKU",
  "qwen-vku-qlora-v2": "Qwen 2.5 7B fine-tune VKU v2",
};
const elapsedSecondsFormatter = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 1 });

export const StreamingChatBox: React.FC = () => {
  const { selectedMajor, profile, riasecAnswers, selectedCareerTags } = useProfileStore();
  const { user, openAuthModal } = useAuthStore();
  const studentId = user?.role === "admin" ? "" : user?.studentId || "";
  const studentName = user?.name || profile?.full_name || "bạn";
  const displayName = studentName.trim().split(" ").slice(-1)[0] || "Nhật";
  const avatarLetter = displayName.charAt(0).toUpperCase();
  const targetMajor = selectedMajor?.major_name || "chưa chọn";
  const idCohort = studentId.match(/^(\d{2})[A-Z]{2,4}\d+$/i)?.[1];
  const accountCohort = user?.cohort?.match(/^K?(\d{2,4})$/i)?.[1];
  const cohortDigits = idCohort || accountCohort;
  const curriculumCohortYear = cohortDigits
    ? (cohortDigits.length === 2 ? 2000 + Number(cohortDigits) : Number(cohortDigits))
    : undefined;

  const [currentSessionId, setCurrentSessionId] = useState<string>("default");
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);

  const [messages, setMessages] = useState<Message[]>([
    {
      role: "assistant",
      content: `Xin chào **${displayName}**! Tôi là Trợ lý Cố vấn Học tập AI của hệ thống MajorMatch. Tôi sẵn sàng giải đáp chi tiết về chuyên ngành **${targetMajor}**, phương pháp ôn tập môn tiên quyết hoặc định hướng làm đồ án thực chiến. Bạn muốn tìm hiểu nội dung nào?`,
    },
  ]);
  const [curriculumProgramSlug, setCurriculumProgramSlug] = useState<string | undefined>();
  const [input, setInput] = useState("");
  const [streamStatus, setStreamStatus] = useState<SseConnectionStatus>("idle");
  const [userScrolledUp, setUserScrolledUp] = useState(false);
  const [modelId, setModelId] = useState<ChatModelId>("qwen-base");
  const [modelCatalog, setModelCatalog] = useState<ChatModelStatus[] | null>(null);
  const [isLoadingHistory, setIsLoadingHistory] = useState(true);

  // Include evidence as well as the visible major/session in callback ownership.
  const contextKey = useMemo(() => JSON.stringify([studentId, currentSessionId, selectedMajor,
    targetMajor, profile, riasecAnswers, selectedCareerTags]),
    [studentId, currentSessionId, selectedMajor, targetMajor, profile, riasecAnswers, selectedCareerTags]);
  const contextKeyRef = useRef(contextKey);
  contextKeyRef.current = contextKey;

  const controllerRef = useRef<SseStreamController | null>(null);
  const activeRequestRef = useRef(0);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const currentAssistantTextRef = useRef<string>("");

  const isStreaming = streamStatus === "connecting" || streamStatus === "streaming";
  const isModelAvailable = modelCatalog?.some((model) => model.id === modelId && model.available);

  useEffect(() => {
    if (!studentId) { setModelCatalog(null); return; }
    const controller = new AbortController();
    const checkModels = async () => {
      try {
        const response = await fetch("/api/v1/chat/models", {
          cache: "no-store",
          signal: controller.signal,
          headers: ApiService.sessionHeaders(),
        });
        if (response.status === 401 || response.status === 403) {
          if (!controller.signal.aborted) setModelCatalog([]);
          return;
        }
        if (!response.ok) throw new Error("Không kiểm tra được model");
        const models: ChatModelStatus[] = await response.json();
        if (!controller.signal.aborted) setModelCatalog(models);
      } catch {
        if (controller.signal.aborted) return;
        // Older deployments only report Ollama through the health endpoint.
        const { private_compute_node: node } = await ApiService.checkHealth();
        if (!controller.signal.aborted) {
          setModelCatalog((previous) => [
            { id: "qwen-base", available: node?.status !== "offline" && node?.ollama_status === "online" },
            ...(previous ?? []).filter((model) => model.id !== "qwen-base").map((model) => ({ ...model, available: false })),
          ]);
        }
      }
    };
    void checkModels();
    const interval = setInterval(() => void checkModels(), 15000);
    return () => {
      controller.abort();
      clearInterval(interval);
    };
  }, [studentId]);

  const loadSessions = useCallback(() => {
    if (!studentId) return;
    const requestedContext = contextKeyRef.current;
    const requestedController = controllerRef.current;
    ApiService.getChatSessions(studentId).then((sess) => {
      if (contextKeyRef.current === requestedContext && controllerRef.current === requestedController) setSessions(sess || []);
    });
  }, [studentId]);

  // Khởi tạo controller, kiểm tra trạng thái HPC Node định kỳ & nạp lịch sử hội thoại
  useEffect(() => {
    const controller = new SseStreamController();
    controllerRef.current = controller;
    let isMounted = true;
    const isCurrent = () => isMounted && contextKeyRef.current === contextKey;
    setStreamStatus("idle");
    setIsLoadingHistory(true);
    setInput("");
    setSessions([]);
    setCurriculumProgramSlug(undefined);
    setMessages([]);
    currentAssistantTextRef.current = "";

    loadSessions();

    const historyRequest = studentId ? ApiService.getChatHistory(studentId, currentSessionId) : Promise.resolve([]);
    historyRequest.then((history) => {
      if (!isCurrent()) return;
      if (history && history.length > 0) {
        setMessages(history);
        setCurriculumProgramSlug(getSelectedVkuProgramSlug(history));
      } else {
        setMessages([
          {
            role: "assistant",
            content: `Xin chào **${displayName}**! Tôi là Trợ lý Cố vấn Học tập AI của hệ thống MajorMatch. Tôi sẵn sàng giải đáp chi tiết về chuyên ngành **${targetMajor}**, phương pháp ôn tập môn tiên quyết hoặc định hướng làm đồ án thực chiến. Bạn muốn tìm hiểu nội dung nào?`,
          },
        ]);
        setCurriculumProgramSlug(undefined);
      }
    }).catch(() => {
      if (isCurrent()) setStreamStatus("error");
    }).finally(() => {
      if (isCurrent()) setIsLoadingHistory(false);
    });

    return () => {
      isMounted = false;
      controller.abort();
      if (controllerRef.current === controller) controllerRef.current = null;
    };
  }, [studentId, displayName, currentSessionId, loadSessions, targetMajor, contextKey]);

  const switchSession = (sid: string) => {
    setCurrentSessionId(sid);
  };

  const createNewSession = () => {
    const newSid = `session-${Date.now().toString(36)}`;
    setCurrentSessionId(newSid);
    setCurriculumProgramSlug(undefined);
    setMessages([
      {
        role: "assistant",
        content: `Đã khởi tạo phiên tư vấn mới. Tôi là Cố vấn AI MajorMatch. Hãy đặt bất kỳ câu hỏi nào về môn học, đồ án hay kỹ năng!`,
      },
    ]);
  };

  // Smart Auto-Scroll
  const scrollToBottom = useCallback((force = false) => {
    if (force || !userScrolledUp) {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [userScrolledUp]);

  useEffect(() => {
    scrollToBottom();
  }, [messages, isStreaming, scrollToBottom]);

  const handleContainerScroll = () => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const isAtBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
    setUserScrolledUp(!isAtBottom);
  };

  const handleStop = () => {
    activeRequestRef.current++;
    controllerRef.current?.abort();
    setStreamStatus("interrupted");
  };

  const handleSend = async (textToSend?: string) => {
    const query = (textToSend || input).trim();
    if (!studentId) { openAuthModal("login"); return; }
    if (!query || isStreaming || isLoadingHistory || !isModelAvailable) return;
    const controller = controllerRef.current;
    if (!controller) return;
    const startedAt = performance.now();
    const requestedContext = contextKey;
    const requestId = ++activeRequestRef.current;
    const isCurrent = () => activeRequestRef.current === requestId && contextKeyRef.current === requestedContext && controllerRef.current === controller;
    const pendingCurriculumQuestion = getPendingCurriculumQuestion(messages);
    const programFromReply = pendingCurriculumQuestion ? detectVkuProgramSlug(query) : undefined;
    const cohortReply = /^(?:khóa\s*|k\s*)?(?:20)?\d{2}$/iu.test(query);
    const clarificationQuestion = programFromReply || cohortReply ? pendingCurriculumQuestion : undefined;
    const programFromMessage = detectVkuProgramSlug(query);
    const requestProgramSlug = programFromReply || programFromMessage || curriculumProgramSlug;
    if (programFromReply || programFromMessage) setCurriculumProgramSlug(requestProgramSlug);

    setInput("");
    setUserScrolledUp(false);
    const userMsg: Message = { role: "user", content: query };
    setMessages((prev) => [...prev, userMsg, { role: "assistant", content: "", requestId }]);

    // Lưu tin nhắn người dùng vào CSDL
    if (studentId) ApiService.saveChatMessage(studentId, "user", query, currentSessionId);

    currentAssistantTextRef.current = "";

    const apiBaseUrl = typeof window !== "undefined" ? "" : (process.env.NEXT_PUBLIC_API_URL || "");
    const endpoint = `${apiBaseUrl}/api/v1/chat/stream`;

    await controller.startStream(
      endpoint,
      {
        message: query,
        model_id: modelId,
        target_major_id: selectedMajor?.major_id,
        student_id: studentId || undefined,
        session_id: currentSessionId,
        curriculum_cohort_year: curriculumCohortYear,
        curriculum_program_slug: requestProgramSlug,
        clarification_question: clarificationQuestion,
        major_focus: targetMajor,
        missing_skills: selectedMajor?.skill_gap?.missing_skills || [],
        context: {
          target_major: targetMajor,
          missing_skills: selectedMajor?.skill_gap?.missing_skills || [],
        },
      },
      {
        headers: ApiService.sessionHeaders(),
        onToken: (token) => {
          if (!isCurrent()) return;
          const firstToken = !currentAssistantTextRef.current;
          currentAssistantTextRef.current += token;
          setMessages((prev) => prev.map((msg) => msg.requestId === requestId ? {
            ...msg,
            content: msg.content + token,
            progress: firstToken
              ? [...(msg.progress ?? []), { phase: "receiving", label: "Đang hiển thị câu trả lời…" }].slice(-10)
              : msg.progress,
          } : msg));
        },
        onStatusChange: (status) => { if (isCurrent()) setStreamStatus(status); },
        onProgress: (progress) => {
          if (!isCurrent()) return;
          setMessages((prev) => prev.map((msg) =>
            msg.requestId === requestId && msg.progress?.at(-1)?.label !== progress.label
              ? { ...msg, progress: [...(msg.progress ?? []), progress].slice(-10) }
              : msg
          ));
        },
        onComplete: () => {
          if (!isCurrent()) return;
          setStreamStatus("completed");
          if (!currentAssistantTextRef.current.trim()) return;
          const elapsedMs = performance.now() - startedAt;
          setMessages((prev) => prev.map((msg) => msg.requestId === requestId ? { ...msg, elapsedMs } : msg));
          if (studentId) {
            ApiService.saveChatMessage(studentId, "assistant", currentAssistantTextRef.current, currentSessionId);
            loadSessions();
          }
        },
        onError: (err) => {
          if (!isCurrent()) return;
          setStreamStatus("error");
          setMessages((prev) => {
            if (prev.length === 0) return prev;
            const next = [...prev];
            const lastIdx = next.length - 1;
            if (next[lastIdx]?.role === "assistant" && !next[lastIdx].content) {
              next[lastIdx] = {
                ...next[lastIdx],
                content: `⚠️ Có lỗi kết nối tới AI Backend: ${err.message}. Vui lòng thử lại.`,
              };
            }
            return next;
          });
        },
      }
    );
  };

  const starterCards = [
    {
      title: "Ôn tập môn tiên quyết",
      desc: "Cần chuẩn bị kiến thức nền nào trước khi học Machine Learning?",
      prompt: "Cần chuẩn bị kiến thức nền nào trước khi học Machine Learning?",
      icon: BookOpen,
      color: "from-blue-500/20 to-indigo-500/20 text-blue-600 dark:text-blue-400",
    },
    {
      title: "Lộ trình thực tập & Cloud",
      desc: "Nên thi chứng chỉ AWS Cloud Practitioner hay Solutions Architect trước kỳ thực tập?",
      prompt: "Nên lấy chứng chỉ Cloud nào trước khi đi thực tập?",
      icon: Award,
      color: "from-amber-500/20 to-orange-500/20 text-amber-600 dark:text-amber-400",
    },
    {
      title: "Xây dựng Portfolio",
      desc: "Chiến lược xây dựng dự án DevOps/CI-CD với Docker và Kubernetes trên GitHub?",
      prompt: "Làm sao để xây dựng dự án DevOps thực chiến chuẩn bị CV?",
      icon: FolderGit2,
      color: "from-emerald-500/20 to-teal-500/20 text-emerald-600 dark:text-emerald-400",
    },
    {
      title: "Cải thiện GPA & Đồ án",
      desc: "Phương pháp cân bằng thời gian giữa học tín chỉ trên lớp và nghiên cứu đồ án?",
      prompt: "Làm sao để cân bằng giữa học trên lớp và làm đồ án cá nhân?",
      icon: GraduationCap,
      color: "from-purple-500/20 to-pink-500/20 text-purple-600 dark:text-purple-400",
    },
  ];

  const samplePrompts = [
    "Cần chuẩn bị kiến thức gì trước khi học Machine Learning?",
    "Lộ trình chứng chỉ AWS trước khi đi thực tập?",
    "Xây dựng đồ án Microservices như thế nào?",
    "Dựa trên hồ sơ hiện có, tôi nên cải thiện kết quả học tập thế nào?",
  ];

  return (
    <div className="flex h-full w-full overflow-hidden relative bg-white/80 dark:bg-slate-950/80 backdrop-blur-md">
      {/* 1. SIDEBAR PHONG CÁCH CHATGPT / GEMINI */}
      <aside
        className={`${
          isSidebarOpen ? "w-72 border-r" : "w-0 border-r-0"
        } transition-[width] duration-300 ease-in-out border-slate-200 dark:border-slate-800/80 bg-slate-50/90 dark:bg-slate-950/60 flex flex-col z-20 shrink-0 overflow-hidden`}
      >
        <div className="w-72 h-full flex flex-col shrink-0">
          {/* Top: New Chat Button */}
          <div className="p-3 border-b border-slate-200 dark:border-slate-800/80 space-y-2">
            <div className="flex items-center justify-between px-1">
              <span className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                <span>Studio Cố vấn AI</span>
              </span>
              <button
                onClick={() => setIsSidebarOpen(false)}
                className="lg:hidden p-1 rounded-lg text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <button
              onClick={createNewSession}
              className="w-full py-2.5 px-3.5 rounded-xl bg-gradient-to-r from-indigo-600 to-indigo-500 hover:from-indigo-500 hover:to-indigo-600 text-white text-xs font-semibold flex items-center justify-center gap-2 shadow-sm shadow-indigo-600/25 transition-all hover:scale-[1.01]"
            >
              <Plus className="w-4 h-4" />
              <span>Cuộc trò chuyện mới</span>
            </button>
          </div>

          {/* Middle: Sessions List */}
          <div className="flex-1 overflow-y-auto p-2 space-y-1">
            <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Lịch sử phiên ({sessions.length})
            </div>

            {sessions.length === 0 ? (
              <div className="p-4 text-center text-xs text-slate-400">
                Chưa có phiên trò chuyện nào trước đó.
              </div>
            ) : (
              sessions.map((s) => {
                const isSelected = currentSessionId === s.session_id;
                return (
                  <button
                    key={s.session_id}
                    onClick={() => switchSession(s.session_id)}
                    className={`w-full p-2.5 rounded-xl text-left transition-all flex items-start gap-2.5 ${
                      isSelected
                        ? "bg-indigo-50 dark:bg-indigo-950/60 text-indigo-950 dark:text-indigo-200 border border-indigo-200 dark:border-indigo-800/80 shadow-xs"
                        : "text-slate-700 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800/50"
                    }`}
                  >
                    <MessageSquare className={`w-3.5 h-3.5 mt-0.5 shrink-0 ${isSelected ? "text-indigo-600 dark:text-indigo-400" : "text-slate-400"}`} />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between text-[11px] font-medium">
                        <span className="truncate">{s.last_message || s.session_id}</span>
                        <span className="text-[9px] text-slate-400 shrink-0 ml-1 font-mono">
                          {s.message_count} tin
                        </span>
                      </div>
                      <div className="text-[9px] text-slate-400 flex items-center gap-1 font-mono mt-0.5">
                        <Clock className="w-2.5 h-2.5" />
                        <span>{s.updated_at ? s.updated_at.split("T")[0] : "Gần đây"}</span>
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {/* Bottom: User Card */}
          <div className="p-3 border-t border-slate-200 dark:border-slate-800/80 bg-slate-100/60 dark:bg-slate-900/40 flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-indigo-600 to-cyan-500 text-white font-bold text-xs flex items-center justify-center shrink-0 shadow-xs">
              {avatarLetter}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                {studentName}
              </p>
              <p className="text-[10px] text-slate-500 font-mono">
                MSSV: <strong className="text-indigo-600 dark:text-indigo-400">{studentId}</strong>
              </p>
            </div>
          </div>
        </div>
      </aside>

      {/* 2. MAIN CHAT STAGE (GEMINI / CHATGPT CENTER STAGE) */}
      <main className="flex-1 flex flex-col h-full min-w-0 relative bg-gradient-to-b from-transparent via-slate-50/20 to-slate-100/40 dark:via-slate-900/10 dark:to-slate-950/20">
        {/* Top Header Bar */}
        <header className="min-h-14 px-4 py-1 border-b border-slate-200 dark:border-slate-800/80 flex flex-wrap gap-x-4 items-center justify-between shrink-0 bg-white dark:bg-slate-900">
          <div className="flex items-center gap-2.5">
            <button
              onClick={() => setIsSidebarOpen(!isSidebarOpen)}
              className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              title={isSidebarOpen ? "Thu gọn thanh bên" : "Mở rộng thanh bên"}
              aria-label={isSidebarOpen ? "Thu gọn thanh bên" : "Mở rộng thanh bên"}
            >
              {isSidebarOpen ? <PanelLeftClose className="w-4 h-4" /> : <PanelLeftOpen className="w-4 h-4" />}
            </button>

            <div className="flex items-center gap-2">
              <div className="w-6 h-6 rounded-lg bg-indigo-600 text-white flex items-center justify-center shadow-xs">
                <Bot className="w-3.5 h-3.5" />
              </div>
              <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                MajorMatch AI
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <div className="flex items-center gap-2 min-w-0 text-sm text-slate-700 dark:text-slate-200">
              <label htmlFor="advisor-chat-model">Model</label>
              <select
                id="advisor-chat-model"
                value={modelId}
                onChange={(event) => setModelId(event.target.value as ChatModelId)}
                disabled={isStreaming || modelCatalog === null}
                className="min-h-11 min-w-0 max-w-full rounded-lg border border-slate-300 bg-white px-2 text-sm text-slate-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-500 disabled:opacity-70 dark:border-slate-600 dark:bg-slate-800 dark:text-white"
              >
                <option value="qwen-base">{CHAT_MODEL_LABELS["qwen-base"]}</option>
                {(modelId === "qwen-vku-qlora" || modelCatalog?.some((model) => model.id === "qwen-vku-qlora")) && (
                  <option value="qwen-vku-qlora">{CHAT_MODEL_LABELS["qwen-vku-qlora"]}</option>
                )}
                {(modelId === "qwen-vku-qlora-v2" || modelCatalog?.some((model) => model.id === "qwen-vku-qlora-v2" && model.available)) && (
                  <option value="qwen-vku-qlora-v2">{CHAT_MODEL_LABELS["qwen-vku-qlora-v2"]}</option>
                )}
              </select>
            </div>
            {/* HPC Status Badge */}
            <div
              aria-live="polite"
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-medium border ${
                isModelAvailable
                  ? "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300"
                  : "bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300"
              }`}
            >
              <Cpu className="w-3 h-3" />
              <span>{!studentId ? "Cần đăng nhập" : modelCatalog === null ? "Đang kiểm tra model" : isModelAvailable ? "Sẵn sàng" : "Model chưa sẵn sàng"}</span>
            </div>

          </div>
        </header>

        {/* Message Stream Scroll Area */}
        <div
          ref={scrollContainerRef}
          onScroll={handleContainerScroll}
          className="flex-1 overflow-y-auto px-3 sm:px-6 py-4 space-y-5 scroll-smooth"
        >
          {isLoadingHistory && <p role="status" className="text-xs text-slate-500">Đang tải lịch sử trò chuyện...</p>}
          {streamStatus === "interrupted" && <p role="status" className="text-xs text-amber-600 dark:text-amber-400">Phản hồi đã dừng hoặc kết nối kết thúc trước khi hoàn tất.</p>}
          {streamStatus === "error" && <p role="alert" className="text-xs text-rose-600 dark:text-rose-400">Chưa nhận được phản hồi hoàn chỉnh. Vui lòng thử lại.</p>}
          {/* Welcome Screen kiểu Gemini nếu chỉ có 1 tin nhắn mặc định */}
          {messages.length <= 1 && (
            <div className="max-w-3xl mx-auto py-8 sm:py-12 space-y-8 animate-in fade-in duration-300">
              <div className="space-y-2">
                <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight bg-gradient-to-r from-indigo-600 via-purple-600 to-cyan-500 bg-clip-text text-transparent">
                  Xin chào, {displayName}!
                </h1>
                <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 font-medium leading-relaxed">
                  Tôi có thể giúp bạn giải đáp những thắc mắc nào về lộ trình đại học, chuẩn đầu ra môn học hay chiến lược thực tập hôm nay?
                </p>
              </div>

              {/* 4 Cards Gợi ý phong cách Gemini */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {starterCards.map((card, idx) => {
                  const Icon = card.icon;
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => handleSend(card.prompt)}
                      className="p-4 rounded-2xl bg-white/80 dark:bg-slate-800/60 border border-slate-200/90 dark:border-slate-800 hover:border-indigo-400 dark:hover:border-indigo-500/50 shadow-xs hover:shadow-md text-left transition-all group flex flex-col justify-between"
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-slate-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                            {card.title}
                          </span>
                          <div className={`w-7 h-7 rounded-lg bg-gradient-to-tr ${card.color} flex items-center justify-center`}>
                            <Icon className="w-3.5 h-3.5" />
                          </div>
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">
                          {card.desc}
                        </p>
                      </div>
                      <div className="mt-3 flex items-center gap-1 text-[10px] font-semibold text-indigo-600 dark:text-indigo-400 opacity-0 group-hover:opacity-100 transition-opacity">
                        <span>Hỏi ngay</span>
                        <ChevronRight className="w-3 h-3" />
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Danh sách tin nhắn hội thoại */}
          <div className="max-w-3xl mx-auto space-y-4">
            {messages.map((msg, idx) => {
              const isCurrentAnswer = msg.role === "assistant" && isStreaming && msg.requestId === activeRequestRef.current;
              const details = msg.progress ?? [];
              const hasElapsedTime = msg.elapsedMs !== undefined;
              return (
                <div
                  key={idx}
                  className={`flex items-start gap-3 ${
                    msg.role === "user" ? "justify-end" : "justify-start"
                  }`}
                >
                  {msg.role === "assistant" && (
                    <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-indigo-600 to-cyan-500 text-white flex items-center justify-center shrink-0 shadow-xs mt-0.5">
                      <Bot className="w-4 h-4" />
                    </div>
                  )}

                  <div className={`flex max-w-[85%] flex-col items-start ${hasElapsedTime ? "min-w-[min(18rem,85%)]" : "min-w-0"}`}>
                    <div
                      className={`max-w-full break-words rounded-2xl px-4 sm:px-5 py-3 text-xs leading-relaxed ${
                        msg.role === "user"
                          ? "bg-indigo-600 text-white shadow-md shadow-indigo-600/20 rounded-tr-xs"
                          : "bg-white dark:bg-slate-900/90 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-800/80 shadow-xs rounded-tl-xs"
                      }`}
                    >
                      {isCurrentAnswer && (
                        <p role="status" className={`flex items-center gap-2 font-medium text-slate-700 dark:text-slate-200 ${msg.content ? "mb-2" : ""}`}>
                          <Loader2 aria-hidden="true" className="h-3.5 w-3.5 shrink-0 animate-spin text-indigo-600 motion-reduce:animate-none dark:text-indigo-400" />
                          {details.at(-1)?.label ?? (streamStatus === "connecting" ? "Đang kết nối tới trợ lý…" : "Đã kết nối. Đang chờ model…")}
                        </p>
                      )}
                      {msg.content ? (
                        msg.role === "assistant" ? (
                          <MarkdownMessage content={msg.content} isStreaming={isCurrentAnswer} />
                        ) : (
                          <span className="whitespace-pre-wrap">{msg.content}</span>
                        )
                      ) : !isCurrentAnswer && (
                        <span className="text-slate-500">Chưa có nội dung phản hồi.</span>
                      )}
                    </div>
                    {msg.role === "assistant" && details.length > 0 && (
                      <details className="group w-full text-xs text-slate-600 dark:text-slate-300">
                        <summary className="flex min-h-11 cursor-pointer list-none flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-lg px-2 py-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-500">
                          <span className="flex items-center gap-1">
                            <ChevronRight aria-hidden="true" className="h-3.5 w-3.5 shrink-0 group-open:rotate-90" />
                            Chi tiết các bước
                          </span>
                          {msg.elapsedMs !== undefined && (
                            <span className="ml-auto tabular-nums">
                              Đã xử lý trong {elapsedSecondsFormatter.format(msg.elapsedMs / 1000)} giây
                            </span>
                          )}
                        </summary>
                        <ol className="ml-2 max-h-40 list-decimal space-y-1 overflow-auto rounded-lg border border-slate-200 bg-slate-50 py-2 pl-7 pr-3 dark:border-slate-700 dark:bg-slate-900">
                          {details.map(({ label }, index) => <li key={index}>{label}</li>)}
                        </ol>
                      </details>
                    )}
                  </div>

                  {msg.role === "user" && (
                    <div className="w-8 h-8 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
                      {avatarLetter}
                    </div>
                  )}
                </div>
              );
            })}
            <div ref={messagesEndRef} />
          </div>
        </div>

        {/* Nút cuộn xuống đáy */}
        {userScrolledUp && (
          <button
            type="button"
            onClick={() => scrollToBottom(true)}
            className="absolute bottom-24 right-6 sm:right-10 p-2.5 rounded-full bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-indigo-600 dark:text-indigo-300 border border-slate-200 dark:border-slate-700 shadow-xl flex items-center gap-1.5 text-xs transition-all z-10"
          >
            <ArrowDown className="w-3.5 h-3.5" />
            <span>Cuộn xuống</span>
          </button>
        )}

        {/* 3. FLOATING INPUT BAR PHONG CÁCH GEMINI / CHATGPT */}
        <div className="p-3 sm:p-4 bg-transparent shrink-0">
          <div className="max-w-3xl mx-auto space-y-2">
            {/* Suggested Prompts Pill Row */}
            {messages.length > 1 && (
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
                <Sparkles className="w-3 h-3 text-amber-500 shrink-0" />
                {samplePrompts.map((p, idx) => (
                  <button
                    key={idx}
                    type="button"
                    disabled={isStreaming || !isModelAvailable}
                    onClick={() => handleSend(p)}
                    className="text-[11px] whitespace-nowrap px-3 py-1 rounded-full bg-white/90 hover:bg-indigo-50 dark:bg-slate-800/90 dark:hover:bg-indigo-950/60 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:border-indigo-300 transition-colors shadow-2xs"
                  >
                    {p}
                  </button>
                ))}
              </div>
            )}

            {/* Input Capsule Box */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSend();
              }}
              className="relative flex items-center rounded-2xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700/80 shadow-md focus-within:border-indigo-500 focus-within:ring-2 focus-within:ring-indigo-500/20 transition-all p-1.5 pl-4"
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Nhắn tin cho Cố vấn AI MajorMatch..."
                disabled={isStreaming || isLoadingHistory}
                className="flex-1 bg-transparent text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none py-2"
              />

              {!studentId ? (
                <button type="button" onClick={() => openAuthModal("login")} className="min-h-11 shrink-0 px-3 text-xs font-semibold text-indigo-700 dark:text-indigo-300">
                  Đăng nhập để chat
                </button>
              ) : isStreaming ? (
                <button
                  type="button"
                  onClick={handleStop}
                  className="p-2 sm:px-3 sm:py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold flex items-center gap-1.5 shadow-xs transition-all"
                  title="Dừng sinh phản hồi"
                >
                  <Square className="w-3.5 h-3.5 fill-current" />
                  <span className="hidden sm:inline">Dừng</span>
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={!input.trim() || isLoadingHistory || !isModelAvailable}
                  className="p-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-30 disabled:hover:bg-indigo-600 text-white shadow-xs transition-all"
                  title="Gửi tin nhắn"
                >
                  <Send className="w-4 h-4" />
                </button>
              )}
            </form>

            <p className="text-[10px] text-center text-slate-400 dark:text-slate-500 font-mono">
              MajorMatch AI có thể phản hồi chưa hoàn hảo. Hãy đối chiếu với Cố vấn học tập khoa CNTT - VKU.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
};
