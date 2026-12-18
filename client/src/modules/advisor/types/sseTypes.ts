/**
 * SSE Protocol Types, Chunk Event Structures & Stream States
 * Mon hoc: Chuyen de 4 - AI Product Development (CS2028)
 * Tac gia: Long Nhat <torikun2005@gmail.com> - Tech Lead & Advisor Module
 */

export type SseConnectionStatus =
  | 'idle'
  | 'connecting'
  | 'streaming'
  | 'completed'
  | 'interrupted'
  | 'error';

export interface SseRawEvent {
  event: string;
  data: string;
  id?: string;
  retry?: number;
}

export interface SseTokenPayload {
  token?: string;
  delta?: string;
  done?: boolean;
  model?: string;
  error?: string;
  progress?: ChatProgress;
}

export interface ChatProgress {
  phase: string;
  label: string;
}

export type ChatModelId = 'qwen-base' | 'qwen-vku-qlora' | 'qwen-vku-qlora-v2';

export interface ChatModelStatus {
  id: ChatModelId;
  available: boolean;
}

export interface StreamChatRequestPayload {
  message: string;
  target_major_id?: string;
  model_id?: ChatModelId;
  student_id?: string;
  session_id?: string;
  conversation_id?: string;
  curriculum_cohort_year?: number;
  curriculum_program_slug?: string;
  clarification_question?: string;
  target_major?: string;
  major_focus?: string;
  missing_skills?: string[];
  context?: {
    target_major?: string;
    missing_skills?: string[];
  };
  context_skills?: {
    mastered: string[];
    missing: string[];
  };
}

export interface StreamChatHandlerOptions {
  signal?: AbortSignal;
  headers?: HeadersInit;
  timeoutMs?: number;
  onToken: (token: string) => void;
  onProgress?: (progress: ChatProgress) => void;
  onStatusChange?: (status: SseConnectionStatus) => void;
  onComplete?: () => void;
  onError?: (error: Error) => void;
}
