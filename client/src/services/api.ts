/**
 * Dịch vụ giao tiếp API: lỗi xử lý không được thay bằng dữ liệu mẫu
 * Phụ trách: LONG NHẬT (Tech Lead & Architecture Core)
 */

import {
  TranscriptParsingResponse,
  CalculateMatchRequest,
  CalculateMatchResponse,
  RoadmapGenerationRequest,
  RoadmapGenerationResponse,
  HealthCheckResponse
} from "../types/api";
import { isRecommendationSnapshotCurrent } from "@/modules/analytics/utils/recommendationSnapshot";

const API_BASE_URL = typeof window !== "undefined" ? "" : (process.env.NEXT_PUBLIC_API_URL || "");

export class ApiService {
  static sessionHeaders(): HeadersInit {
    const token = typeof window !== "undefined" ? localStorage.getItem("majormatch_auth_token") : null;
    return token ? { Authorization: `Bearer ${token}` } : {};
  }

  private static studentFetch(url: string, init: RequestInit = {}): Promise<Response> {
    const headers = new Headers(init.headers);
    new Headers(this.sessionHeaders()).forEach((value, key) => headers.set(key, value));
    return fetch(url, { ...init, headers });
  }

  private static async waitForJob(response: Response): Promise<Response> {
    if (response.status !== 202) return response;
    const { job_id: jobId } = await response.json();
    if (typeof jobId !== "string" || !/^[a-f0-9]{32}$/.test(jobId)) {
      throw new Error("Máy chủ trả mã tác vụ không hợp lệ.");
    }
    const deadline = Date.now() + 30 * 60 * 1000;
    while (Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 2500));
      const poll = await this.studentFetch(`${API_BASE_URL}/api/v1/jobs/${jobId}`, {
        cache: "no-store",
        signal: AbortSignal.timeout(10000),
      }).catch(() => null);
      if (!poll || poll.status >= 500 || poll.status === 429) continue;
      if (!poll.ok) return poll;
      const job = await poll.json();
      if (job.status === "succeeded" || job.status === "failed") {
        return new Response(JSON.stringify(job.result), {
          status: job.http_status,
          headers: { "Content-Type": "application/json" },
        });
      }
    }
    throw new Error("Tác vụ vẫn đang chờ. Kết quả sẽ được lưu vào hồ sơ khi xử lý xong.");
  }

  static revokeStudentSession(token: string): Promise<Response> {
    return fetch(`${API_BASE_URL}/api/v1/auth/logout`, {
      method: "POST", headers: { Authorization: `Bearer ${token}` }, keepalive: true,
    });
  }

  private static adminHeaders(): HeadersInit {
    const token = typeof window !== "undefined" ? localStorage.getItem("majormatch_auth_token") : null;
    if (!token) throw new Error("Vui lòng đăng nhập bằng tài khoản quản trị.");
    return { Authorization: `Bearer ${token}` };
  }

  private static async requireAdminResponse(res: Response): Promise<void> {
    if (res.ok) return;
    if (res.status === 401 || res.status === 403) {
      throw new Error("Phiên quản trị đã hết hạn hoặc không có quyền. Vui lòng đăng nhập lại.");
    }
    throw new Error(`Không thể tải dữ liệu quản trị (HTTP ${res.status}). Vui lòng thử lại.`);
  }
  /**
   * Kiểm tra tình trạng kết nối tới Backend HPC
   */
  static async checkHealth(): Promise<HealthCheckResponse> {
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/health`, {
        method: "GET",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(5000)
      });
      if (!res.ok) throw new Error("Backend unhealthy");
      return await res.json();
    } catch (err) {
      return {
        status: "offline",
        gateway_node: {
          device: "Linux Edge Gateway Node",
          os: "Ubuntu 22.04 LTS (Offline)",
          sqlite_cache_size_kb: 0
        },
        private_compute_node: {
          device: "Private HPC Compute Node",
          gpu_status: "Offline",
          vram_used_mb: 0,
          vram_total_mb: 0,
          ollama_status: "offline",
          active_model: "offline"
        }
      };
    }
  }

  /**
   * Tải lên và bóc tách tệp PDF học bạ/CV qua endpoint chuẩn của Backend HPC
   * Endpoint: POST /api/v1/profile/upload-transcript
   */
  static async parseTranscript(file: File, studentId?: string): Promise<TranscriptParsingResponse> {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("document_type", "transcript");
    if (studentId) {
      formData.append("student_id", studentId);
    }

    const res = await this.waitForJob(await this.studentFetch(`${API_BASE_URL}/api/v1/profile/upload-transcript`, {
      method: "POST",
      body: formData,
      signal: AbortSignal.timeout(120000)
    }));

    if (!res.ok) {
      const errorBody = await res.json().catch(() => null);
      const detail = errorBody?.detail;
      const message = typeof detail === "string" ? detail : detail?.message || detail?.detail;
      throw new Error(message || `Không đọc được tệp PDF (HTTP ${res.status}). Vui lòng thử lại.`);
    }

    const data = await res.json();
    const profile = data.profile_data || data.profile;
    if (data.status !== "success" || !profile || profile.is_valid_profile !== true ||
        !Array.isArray(profile.courses) || !Array.isArray(profile.detected_skills)) {
      throw new Error("Chưa có dữ liệu trích xuất hợp lệ từ CV. Hãy kiểm tra tệp và tải lại.");
    }
    return { ...data, profile_data: profile, profile };
  }

  /**
   * Lưu hồ sơ học tập và kỹ năng vào CSDL SQLite
   * Endpoint: POST /api/v1/profile/{student_id}
   */
  static async saveProfile(studentId: string, profileData: any): Promise<boolean> {
    try {
      const res = await this.studentFetch(`${API_BASE_URL}/api/v1/profile/${encodeURIComponent(studentId)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(profileData),
        signal: AbortSignal.timeout(6000)
      });
      return res.ok;
    } catch (err) {
      console.warn("saveProfile failed:", err);
      return false;
    }
  }

  /**
   * Lấy hồ sơ học tập và kỹ năng từ CSDL SQLite
   * Endpoint: GET /api/v1/profile/{student_id}
   */
  static async getProfile(studentId: string): Promise<any | null> {
    try {
      const res = await this.studentFetch(`${API_BASE_URL}/api/v1/profile/${encodeURIComponent(studentId)}`, {
        method: "GET",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(6000)
      });
      if (!res.ok) return null;
      return await res.json();
    } catch {
      return null;
    }
  }

  /**
   * Tính toán độ phù hợp chuyên ngành & đo lường khoảng cách kỹ năng (Skill Gap)
   * Endpoint: POST /api/v1/assessment/calculate-match
   */
  static async calculateMatch(
    requestPayload: CalculateMatchRequest
  ): Promise<CalculateMatchResponse> {
    const res = await this.waitForJob(await this.studentFetch(`${API_BASE_URL}/api/v1/assessment/calculate-match`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(requestPayload),
      signal: AbortSignal.timeout(295000)
    }));

    if (!res.ok) {
      const errorBody = await res.json().catch(() => null);
      const detail = errorBody?.detail;
      const message = typeof detail === "string" ? detail : detail?.message;
      throw new Error(message || `Tính toán bằng AI thất bại (HTTP ${res.status}). Không sử dụng dữ liệu mẫu.`);
    }

    const data: CalculateMatchResponse = await res.json();
    if (!isRecommendationSnapshotCurrent(data, requestPayload.target_career_tags)) {
      throw new Error("Kết quả AI không khớp chính xác với các lĩnh vực đã chọn. Hãy phân tích lại.");
    }
    return {
      ...data,
      top_recommendations: data.top_matches
    };
  }

  /**
   * Truy vấn CSDL thật lấy kết quả đánh giá kỹ năng đã lưu của sinh viên
   * Endpoint: GET /api/v1/assessment/{student_id}
   */
  static async getSavedAssessment(studentId: string = "SV-2025001"): Promise<CalculateMatchResponse | null> {
    try {
      const res = await this.studentFetch(`${API_BASE_URL}/api/v1/assessment/${encodeURIComponent(studentId)}`, {
        method: "GET",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(6000)
      });

      if (!res.ok) return null;

      const data: CalculateMatchResponse = await res.json();
      return {
        ...data,
        top_recommendations: data.top_matches
      };
    } catch {
      return null;
    }
  }

  /**
   * Lưu hoặc cập nhật kết quả đánh giá kỹ năng vào CSDL SQLite
   * Endpoint: POST /api/v1/assessment/{student_id}
   */
  static async saveAssessment(
    studentId: string = "SV-2025001",
    assessmentData: any
  ): Promise<boolean> {
    try {
      const res = await this.studentFetch(`${API_BASE_URL}/api/v1/assessment/${encodeURIComponent(studentId)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(assessmentData),
        signal: AbortSignal.timeout(6000)
      });
      return res.ok;
    } catch {
      return false;
    }
  }

  /**
   * Alias tương thích ngược cho analyzeSkillGap
   */
  static async analyzeSkillGap(
    targetCareer: string,
    userSkills?: string[],
    riasecScores?: Record<string, number>
  ): Promise<CalculateMatchResponse> {
    const holland: any = {
      realistic: riasecScores?.R || riasecScores?.r || 3.0,
      investigative: riasecScores?.I || riasecScores?.i || 3.0,
      artistic: riasecScores?.A || riasecScores?.a || 3.0,
      social: riasecScores?.S || riasecScores?.s || 3.0,
      enterprising: riasecScores?.E || riasecScores?.e || 3.0,
      conventional: riasecScores?.C || riasecScores?.c || 3.0
    };
    return this.calculateMatch({
      holland_scores: holland,
      target_career_tags: [targetCareer || "ai_engineer"]
    });
  }

  /**
   * Sinh lộ trình học tập cá nhân hóa qua RAG & Qwen 2.5 LLM
   * Endpoint: POST /api/v1/roadmap/generate
   */
  static async generateRoadmap(
    payload: RoadmapGenerationRequest
  ): Promise<RoadmapGenerationResponse> {
    const res = await this.waitForJob(await this.studentFetch(`${API_BASE_URL}/api/v1/roadmap/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(140000)
    }));

    if (!res.ok) {
      const errorBody = await res.json().catch(() => null);
      const detail = typeof errorBody?.detail === "string" ? errorBody.detail : null;
      throw new Error(detail || `Sinh lộ trình học tập thất bại (HTTP ${res.status}).`);
    }

    return this.normalizeRoadmap(await res.json(), payload);
  }

  private static normalizeRoadmap(data: any, payload?: RoadmapGenerationRequest): RoadmapGenerationResponse {
    const readiness = data.job_readiness_percentage ?? data.readiness_score ?? null;
    const rawList = data.phases || data.semesters || [];
    const phases = rawList.map((item: any, idx: number) => {
      const phaseNum = item.phase_number || item.semester_number || (idx + 1);
      const cleanTitle = (item.phase_title || item.semester_title || item.semester_name || `Giai đoạn ${phaseNum}`)
        .replace(/Học kỳ \d+:?/gi, `Giai đoạn ${phaseNum}:`)
        .replace(/Kỳ \d+:?/gi, `Giai đoạn ${phaseNum}:`);

      return {
        phase_number: phaseNum,
        phase_title: cleanTitle,
        semester_name: cleanTitle,
        target_focus: item.target_focus || "Phát triển năng lực chuyên môn và đồ án thực chiến",
        milestone_skills: item.milestone_skills || [],
        recommended_courses: item.recommended_courses || [],
        certifications: item.certifications || [],
        practical_projects: item.practical_projects || (item.practical_project ? [item.practical_project] : [])
      };
    });

    return {
      status: "success",
      student_id: data.student_id || payload?.student_id,
      target_major: data.target_major,
      target_major_id: data.target_major_id || payload?.target_major_id,
      curriculum_cohort_year: data.curriculum_cohort_year ?? undefined,
      curriculum_sources: data.curriculum_sources ?? [],
      roadmap_basis: data.roadmap_basis ?? (data.curriculum_sources?.length ? "vku_curriculum" : "unknown"),
      job_readiness_percentage: readiness ?? undefined,
      readiness_score: readiness,
      initial_readiness_score: data.initial_readiness_score ?? readiness,
      total_milestones: phases.length,
      semesters: phases,
      phases,
      completed_items: data.completed_items || {}
    };
  }

  /**
   * Truy vấn CSDL thật lấy lộ trình đã lưu của sinh viên
   * Endpoint: GET /api/v1/roadmap/{student_id}
   */
  static async getSavedRoadmaps(studentId: string): Promise<RoadmapGenerationResponse[] | null> {
    const res = await this.studentFetch(`${API_BASE_URL}/api/v1/roadmaps/${encodeURIComponent(studentId)}`, {
      signal: AbortSignal.timeout(6000), cache: "no-store",
    });
    if (!res.ok) return null;
    const { roadmaps } = await res.json();
    return Array.isArray(roadmaps) ? roadmaps.map((roadmap) => this.normalizeRoadmap(roadmap)) : null;
  }

  static async getSavedRoadmap(studentId: string = "SV-2025001", majorId?: string): Promise<RoadmapGenerationResponse | null> {
    try {
      const query = majorId ? `?major_id=${encodeURIComponent(majorId)}` : "";
      const res = await this.studentFetch(`${API_BASE_URL}/api/v1/roadmap/${encodeURIComponent(studentId)}${query}`, {
        method: "GET",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(6000)
      });

      if (!res.ok) return null;

      return this.normalizeRoadmap(await res.json());
    } catch {
      return null;
    }
  }

  /**
   * Cập nhật tiến độ hoàn thành các checkbox môn học/đồ án vào CSDL thật
   * Endpoint: POST /api/v1/roadmap/{student_id}/progress
   */
  static async saveRoadmapProgress(
    studentId: string,
    majorId: string,
    completedItems: Record<string, boolean>,
  ): Promise<boolean> {
    try {
      const res = await this.studentFetch(`${API_BASE_URL}/api/v1/roadmap/${encodeURIComponent(studentId)}/progress`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          target_major_id: majorId,
          completed_items: completedItems,
        }),
        signal: AbortSignal.timeout(5000)
      });
      return res.ok;
    } catch {
      return false;
    }
  }

  /**
   * Trợ lý ảo cố vấn nghề nghiệp Streaming Chat (Server-Sent Events)
   * Endpoint: POST /api/v1/chat/stream
   */
  static async streamChat(
    message: string,
    targetMajor: string,
    onChunk: (chunk: string) => void,
    onComplete: () => void,
    onError: (err: any) => void,
    skillsContext?: { mastered?: string[]; missing?: string[] }
  ) {
    try {
      const res = await this.studentFetch(`${API_BASE_URL}/api/v1/chat/stream`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "text/event-stream"
        },
        body: JSON.stringify({
          conversation_id: `conv-${Date.now()}`,
          message,
          major_focus: targetMajor,
          mastered_skills: skillsContext?.mastered || [],
          missing_skills: skillsContext?.missing || [],
          student_profile_context: `Định hướng: ${targetMajor} | Kỹ năng cần bù đắp: ${skillsContext?.missing?.join(", ") || "Chưa xác định"}`,
          context: {
            target_major: targetMajor,
            missing_skills: skillsContext?.missing || []
          }
        })
      });

      if (!res.ok || !res.body) {
        throw new Error(`HTTP_${res.status}: Lỗi kết nối luồng chat`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder("utf-8");
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const text = decoder.decode(value, { stream: true });
        buffer += text;

        const lines = buffer.split("\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          const trimmed = line.trim();
          if (trimmed.startsWith("data:")) {
            const dataContent = trimmed.slice(5).trim();
            if (dataContent === "[DONE]") {
              break;
            }
            try {
              const parsed = JSON.parse(dataContent);
              const token = parsed.token || parsed.delta || "";
              if (token) onChunk(token);
            } catch {
              if (dataContent) onChunk(dataContent + " ");
            }
          }
        }
      }
      onComplete();
    } catch (err) {
      console.error("Chat stream error (HPC/Backend offline or unreachable):", err);
      onError(err);
    }
  }

  /**
   * Lấy lịch sử đoạn chat từ CSDL SQLite theo session_id
   * Endpoint: GET /api/v1/chat/history/{student_id}?session_id={session_id}
   */
  static async getChatHistory(
    studentId: string = "SV-2025001",
    sessionId?: string
  ): Promise<Array<{ role: "user" | "assistant"; content: string; session_id?: string }>> {
    try {
      const url = sessionId
        ? `${API_BASE_URL}/api/v1/chat/history/${encodeURIComponent(studentId)}?session_id=${encodeURIComponent(sessionId)}`
        : `${API_BASE_URL}/api/v1/chat/history/${encodeURIComponent(studentId)}`;
      const res = await this.studentFetch(url, {
        method: "GET",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(5000)
      });
      if (!res.ok) return [];
      const data = await res.json();
      return (data.messages || []).map((m: any) => ({
        role: m.role as "user" | "assistant",
        content: m.content,
        session_id: m.session_id
      }));
    } catch {
      return [];
    }
  }

  /**
   * Lưu tin nhắn vào CSDL SQLite kèm session_id
   * Endpoint: POST /api/v1/chat/history/{student_id}
   */
  static async saveChatMessage(
    studentId: string = "SV-2025001",
    role: "user" | "assistant",
    content: string,
    sessionId: string = "default"
  ): Promise<boolean> {
    try {
      const res = await this.studentFetch(`${API_BASE_URL}/api/v1/chat/history/${encodeURIComponent(studentId)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role, content, session_id: sessionId }),
        signal: AbortSignal.timeout(5000)
      });
      return res.ok;
    } catch {
      return false;
    }
  }

  /**
   * Lấy danh sách các phiên tư vấn AI của sinh viên
   * Endpoint: GET /api/v1/chat/sessions/{student_id}
   */
  static async getChatSessions(studentId: string = "SV-2025001"): Promise<any[]> {
    try {
      const res = await this.studentFetch(`${API_BASE_URL}/api/v1/chat/sessions/${encodeURIComponent(studentId)}`, {
        method: "GET",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(5000)
      });
      if (!res.ok) return [];
      const data = await res.json();
      return data.sessions || [];
    } catch {
      return [];
    }
  }

  /**
   * Lấy số liệu thống kê tổng quan CSDL cho Admin Dashboard
   * Endpoint: GET /api/v1/admin/stats
   */
  static async getAdminStats(): Promise<any> {
    const res = await fetch(`${API_BASE_URL}/api/v1/admin/stats`, {
      headers: this.adminHeaders(),
      signal: AbortSignal.timeout(8000)
    });
    await this.requireAdminResponse(res);
    return res.json();
  }

  static async getAdminAudit(): Promise<any> {
    const res = await fetch(`${API_BASE_URL}/api/v1/admin/audit?limit=30`, {
      headers: this.adminHeaders(),
      cache: "no-store",
      signal: AbortSignal.timeout(8000)
    });
    await this.requireAdminResponse(res);
    return res.json();
  }

  static async createAdminBackup(): Promise<any> {
    const res = await fetch(`${API_BASE_URL}/api/v1/admin/backup`, {
      method: "POST",
      headers: this.adminHeaders(),
      signal: AbortSignal.timeout(15000)
    });
    await this.requireAdminResponse(res);
    return res.json();
  }

  static async getAdminSystemHealth(): Promise<any> {
    const res = await fetch(`${API_BASE_URL}/api/v1/health`, {
      headers: this.adminHeaders(),
      cache: "no-store",
      signal: AbortSignal.timeout(8000)
    });
    if (!res.ok) throw new Error(`Không thể kiểm tra hạ tầng (HTTP ${res.status}).`);
    return res.json();
  }

  /**
   * Lấy danh sách bản ghi theo bảng kèm tìm kiếm và phân trang
   * Endpoint: GET /api/v1/admin/table/{table_name}
   */
  static async getAdminTableRecords(
    tableName: string,
    search?: string,
    limit: number = 50,
    offset: number = 0
  ): Promise<any> {
    const queryParams = new URLSearchParams({ limit: String(limit), offset: String(offset) });
    if (search?.trim()) queryParams.set("search", search.trim());
    const res = await fetch(`${API_BASE_URL}/api/v1/admin/table/${encodeURIComponent(tableName)}?${queryParams.toString()}`, {
      headers: this.adminHeaders(),
      signal: AbortSignal.timeout(8000)
    });
    await this.requireAdminResponse(res);
    return res.json();
  }

  /**
   * Xóa một bản ghi cụ thể theo khóa chính
   * Endpoint: DELETE /api/v1/admin/table/{table_name}/{record_id}
   */
  static async deleteAdminRecord(tableName: string, recordId: string, majorId?: string): Promise<boolean> {
    const query = majorId ? `?major_id=${encodeURIComponent(majorId)}` : "";
    const res = await fetch(`${API_BASE_URL}/api/v1/admin/table/${encodeURIComponent(tableName)}/${encodeURIComponent(recordId)}${query}`, {
      method: "DELETE",
      headers: this.adminHeaders(),
      signal: AbortSignal.timeout(8000)
    });
    await this.requireAdminResponse(res);
    return true;
  }

  /**
   * Lưu kết quả và từng câu trả lời trắc nghiệm RIASEC vào CSDL Cloud
   * Endpoint: POST /api/v1/survey/riasec
   */
  static async saveRiasecSurvey(
    studentId: string = "SV-2025001",
    answers: Record<number, number>,
    scores: Record<string, number>,
    dominantCode: string = "I"
  ): Promise<boolean> {
    try {
      const res = await this.studentFetch(`${API_BASE_URL}/api/v1/survey/riasec`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          student_id: studentId,
          answers,
          scores,
          dominant_code: dominantCode
        }),
        signal: AbortSignal.timeout(6000)
      });
      return res.ok;
    } catch (err) {
      console.warn("saveRiasecSurvey failed:", err);
      return false;
    }
  }

  /**
   * Lấy câu trả lời và kết quả khảo sát RIASEC đã lưu của sinh viên
   * Endpoint: GET /api/v1/survey/riasec/{student_id}
   */
  static async getRiasecSurvey(studentId: string = "SV-2025001"): Promise<any | null> {
    try {
      const res = await this.studentFetch(`${API_BASE_URL}/api/v1/survey/riasec/${encodeURIComponent(studentId)}`, {
        method: "GET",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(6000)
      });
      if (!res.ok) return null;
      return await res.json();
    } catch {
      return null;
    }
  }

  /**
   * Lấy danh sách tổng hợp tất cả sinh viên cho Site Admin
   * Endpoint: GET /api/v1/admin/students
   */
  static async getAdminStudents(): Promise<any[]> {
    const res = await fetch(`${API_BASE_URL}/api/v1/admin/students`, {
      headers: this.adminHeaders(),
      signal: AbortSignal.timeout(8000)
    });
    await this.requireAdminResponse(res);
    const data = await res.json();
    return data.students || [];
  }

  /**
   * Tải về file xuất dữ liệu CSV hoặc JSON toàn hệ thống
   * Endpoint: GET /api/v1/admin/export?format={csv|json}
   */
  static async exportAdminData(format: "csv" | "json" = "csv", table?: string): Promise<void> {
    try {
      const query = new URLSearchParams({ format });
      if (table) query.set("table", table);
      const url = `${API_BASE_URL}/api/v1/admin/export?${query.toString()}`;

      if (format === "csv") {
        const res = await fetch(url, { headers: this.adminHeaders() });
        await this.requireAdminResponse(res);
        const blob = await res.blob();
        const downloadUrl = window.URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = downloadUrl;
        a.download = table ? `majormatch_${table}_export.csv` : "majormatch_all_students_export.csv";
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.URL.revokeObjectURL(downloadUrl);
      } else {
        const res = await fetch(url, { headers: this.adminHeaders() });
        await this.requireAdminResponse(res);
        const json = await res.json();
        const blob = new Blob([JSON.stringify(json, null, 2)], { type: "application/json" });
        const downloadUrl = window.URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = downloadUrl;
        a.download = table ? `majormatch_${table}_export.json` : "majormatch_all_students_export.json";
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.URL.revokeObjectURL(downloadUrl);
      }
    } catch (err) {
      console.error("exportAdminData error:", err);
      throw err;
    }
  }

  /**
   * Truy xuất toàn bộ trạng thái cá nhân hóa của sinh viên từ CSDL
   * Endpoint: GET /api/v1/user/{student_id}/full-state
   */
  static async getUserFullState(studentId: string = "SV-2025001"): Promise<any | null> {
    try {
      const res = await this.studentFetch(`${API_BASE_URL}/api/v1/user/${encodeURIComponent(studentId)}/full-state`, {
        method: "GET",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(8000)
      });
      if (!res.ok) return null;
      return await res.json();
    } catch (err) {
      console.warn("getUserFullState error:", err);
      return null;
    }
  }

  /**
   * Đăng ký tài khoản sinh viên mới vào CSDL thật
   * Endpoint: POST /api/v1/auth/register
   */
  static async register(payload: {
    student_id: string;
    email: string;
    password: string;
    full_name: string;
    university?: string;
    major?: string;
    cohort?: string;
  }): Promise<{ status: string; token: string; user: any }> {
    const res = await fetch(`${API_BASE_URL}/api/v1/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(10000)
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({ detail: "Đăng ký tài khoản thất bại." }));
      throw new Error(err.detail || `Lỗi đăng ký (HTTP ${res.status})`);
    }

    return await res.json();
  }

  /**
   * Đăng nhập tài khoản sinh viên bằng MSSV hoặc Email
   * Endpoint: POST /api/v1/auth/login
   */
  static async login(identifier: string, password: string): Promise<{ status: string; token: string; user: any }> {
    const res = await fetch(`${API_BASE_URL}/api/v1/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ identifier, password }),
      signal: AbortSignal.timeout(10000)
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({ detail: "Thông tin đăng nhập không chính xác." }));
      throw new Error(err.detail || `Lỗi đăng nhập (HTTP ${res.status})`);
    }

    return await res.json();
  }

  /**
   * Truy xuất thông tin người dùng theo MSSV
   * Endpoint: GET /api/v1/auth/me/{student_id}
   */
  static async getMe(studentId: string): Promise<any | null> {
    const res = await this.studentFetch(`${API_BASE_URL}/api/v1/auth/me/${encodeURIComponent(studentId)}`, {
      cache: "no-store", signal: AbortSignal.timeout(6000),
    });
    if ([401, 403, 404].includes(res.status)) return null;
    if (!res.ok) throw new Error("Chưa kiểm tra được phiên đăng nhập.");
    return await res.json();
  }

  /**
   * Cập nhật điểm GPA, số tín chỉ tích lũy hoặc họ tên sinh viên vào CSDL SQLite
   * Endpoint: POST /api/v1/user/{student_id}/profile
   */
  static async updateUserProfile(
    studentId: string,
    payload: {
      cumulative_gpa?: number;
      gpa?: number;
      total_credits?: number;
      completed_credits?: number;
      full_name?: string;
    }
  ): Promise<boolean> {
    try {
      const res = await this.studentFetch(`${API_BASE_URL}/api/v1/user/${encodeURIComponent(studentId)}/profile`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(6000)
      });
      return res.ok;
    } catch (err) {
      console.error("updateUserProfile error:", err);
      return false;
    }
  }
}



