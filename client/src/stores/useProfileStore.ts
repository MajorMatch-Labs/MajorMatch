/**
 * Zustand Global Reactive Store cho MajorMatch Client
 * Quản lý State toàn cục, tích hợp trực tiếp API Service & tính toán động Web 2.0
 * Phụ trách: LONG NHẬT (Tech Lead & Architecture Core)
 */

import { create } from "zustand";
import { persist } from "zustand/middleware";
import {
  ProfileData,
  CalculateMatchResponse,
  MajorMatchRankItem,
  RoadmapGenerationResponse,
  CalculateMatchRequest,
  HollandScores,
  CourseInputAssessment
} from "../types/api";
import { ApiService } from "../services/api";

let progressQueue = Promise.resolve();

function roadmapIndex(roadmaps: RoadmapGenerationResponse[]): Record<string, RoadmapGenerationResponse> {
  return Object.fromEntries(roadmaps.flatMap((item) => item.target_major_id ? [[item.target_major_id, item]] : []));
}

interface ProfileState {
  // Dữ liệu hồ sơ học tập
  profile: ProfileData | null;
  uploadedFileName: string | null;
  isUploading: boolean;

  // Trắc nghiệm Holland RIASEC & Định hướng nghề nghiệp
  riasecScores: Record<string, number>;
  riasecAnswers: Record<number, number>;
  selectedCareerTags: string[];

  // Kết quả phân tích Skill Gap & Ngành đề xuất
  analysisResult: CalculateMatchResponse | null;
  analysisStudentId: string | null;
  selectedMajor: MajorMatchRankItem | null;
  isAnalyzing: boolean;

  // Lộ trình học tập cá nhân hóa & Tương tác động Web 2.0 (Hỗ trợ đa chuyên ngành)
  roadmap: RoadmapGenerationResponse | null;
  roadmapsByMajor: Record<string, RoadmapGenerationResponse>;
  isGeneratingRoadmap: boolean;
  completedItems: Record<string, boolean>; // key: course_code hoặc project_title
  dynamicReadinessScore: number;


  // Actions đồng bộ
  setProfile: (profile: ProfileData, fileName: string) => void;
  updateProfileDetails: (details: Partial<Pick<ProfileData, "full_name">>) => void;
  setUploading: (val: boolean) => void;
  setRiasecScore: (group: string, score: number) => void;
  setRiasecAnswers: (answers: Record<number, number>) => void;
  toggleCareerTag: (tagId: string) => void;
  setAnalysisResult: (res: CalculateMatchResponse) => void;
  setSelectedMajor: (major: MajorMatchRankItem) => void;
  setAnalyzing: (val: boolean) => void;
  setRoadmap: (roadmap: RoadmapGenerationResponse) => void;
  setGeneratingRoadmap: (val: boolean) => void;

  // Web 2.0 Dynamic State: Toggle checkbox môn học / đồ án và tính toán lại điểm tức thì
  toggleCompletedItem: (itemId: string, itemType: "course" | "project") => void;
  resetAll: () => void;

  // Async Actions tích hợp API Client
  uploadTranscriptAction: (file: File) => Promise<void>;
  calculateMatchAction: () => Promise<void>;
  generateRoadmapAction: () => Promise<void>;
  loadSavedRoadmapAction: (studentId?: string) => Promise<boolean>;
  loadSavedAssessmentAction: (studentId?: string) => Promise<boolean>;
  loadAndSyncAllDataAction: (studentId?: string) => Promise<boolean>;

  // Hydration state
  hasHydrated: boolean;
  setHasHydrated: (val: boolean) => void;
}

export const useProfileStore = create<ProfileState>()(
  persist(
    (set, get) => ({
      profile: null,
      uploadedFileName: null,
      isUploading: false,

      riasecScores: {},
      riasecAnswers: {},
      selectedCareerTags: [],

      analysisResult: null,
      analysisStudentId: null,
      selectedMajor: null,
      isAnalyzing: false,

      roadmap: null,
      roadmapsByMajor: {},
      isGeneratingRoadmap: false,
      completedItems: {},
      dynamicReadinessScore: 0,
      hasHydrated: false,

      setHasHydrated: (hasHydrated) => set({ hasHydrated }),
      setProfile: (profile, fileName) => set({ profile, uploadedFileName: fileName, analysisResult: null, analysisStudentId: null, selectedMajor: null, roadmap: null, roadmapsByMajor: {}, completedItems: {}, dynamicReadinessScore: 0 }),
      updateProfileDetails: (details) => set((state) => ({
        profile: state.profile ? { ...state.profile, ...details } : state.profile,
      })),
      setUploading: (isUploading) => set({ isUploading }),

      setRiasecScore: (group, score) =>
        set((state) => ({
          riasecScores: { ...state.riasecScores, [group]: score }
        })),

      setRiasecAnswers: (answers) => set({
        riasecAnswers: answers,
        analysisResult: null,
        analysisStudentId: null,
        selectedMajor: null,
        roadmap: null,
        roadmapsByMajor: {},
        completedItems: {},
        dynamicReadinessScore: 0
      }),

      toggleCareerTag: (tagId) =>
        set((state) => {
          const exists = state.selectedCareerTags.includes(tagId);
          if (exists) {
            return { selectedCareerTags: state.selectedCareerTags.filter((t) => t !== tagId), analysisResult: null, analysisStudentId: null, selectedMajor: null, roadmap: null, roadmapsByMajor: {}, completedItems: {}, dynamicReadinessScore: 0 };
          }
          if (state.selectedCareerTags.length >= 5) return state; // Giới hạn 5 thẻ
          return { selectedCareerTags: [...state.selectedCareerTags, tagId], analysisResult: null, analysisStudentId: null, selectedMajor: null, roadmap: null, roadmapsByMajor: {}, completedItems: {}, dynamicReadinessScore: 0 };
        }),

      setAnalysisResult: (res) => {
        const enrichedMatches = res.top_matches || res.top_recommendations || [];
        set({
          analysisResult: {
            ...res,
            top_matches: enrichedMatches,
            top_recommendations: enrichedMatches
          },
          analysisStudentId: get().profile?.student_id || null,
          selectedMajor: enrichedMatches[0] || null
        });
      },

      setSelectedMajor: (major) =>
        set((state) => {
          const majorId = major.major_id;
          // Tìm xem chuyên ngành này đã có lộ trình được lưu chưa
          const savedRoadmap =
            state.roadmapsByMajor?.[majorId] ||
            (state.roadmap?.target_major_id === majorId ? state.roadmap : null);

          if (savedRoadmap && savedRoadmap.semesters && savedRoadmap.semesters.length > 0) {
            return {
              selectedMajor: major,
              roadmap: savedRoadmap,
              completedItems: savedRoadmap.completed_items || {},
              dynamicReadinessScore:
                savedRoadmap.readiness_score ?? savedRoadmap.job_readiness_percentage ?? 0
            };
          }

          // Chuyên ngành chưa được tạo lộ trình: đặt roadmap = null, chỉ hiện % match hiện tại
          return {
            selectedMajor: major,
            roadmap: null,
            completedItems: {},
            dynamicReadinessScore: major.match_percentage ?? 0
          };
        }),

      setAnalyzing: (isAnalyzing) => set({ isAnalyzing }),

      setRoadmap: (roadmap) =>
        set((state) => {
          const majorId = roadmap.target_major_id || state.selectedMajor?.major_id;
          const active = { ...roadmap, target_major_id: majorId };
          return {
            roadmap: active,
            roadmapsByMajor: {
              ...(state.roadmapsByMajor || {}),
              ...(majorId ? { [majorId]: active } : {}),
            },
            dynamicReadinessScore: roadmap.readiness_score ?? roadmap.job_readiness_percentage ?? 0,
            completedItems: roadmap.completed_items || {}
          };
        }),

      setGeneratingRoadmap: (isGeneratingRoadmap) => set({ isGeneratingRoadmap }),


      toggleCompletedItem: (itemId) => {
        const { profile, roadmap, completedItems } = get();
        const studentId = profile?.student_id;
        const majorId = roadmap?.target_major_id;
        if (!roadmap || !studentId || !majorId) return;
        const base = roadmap.initial_readiness_score ?? roadmap.readiness_score;
        const items = new Set(roadmap.semesters.flatMap((phase) => [
          ...(phase.recommended_courses ?? []).map((course) => course.course_code),
          ...(phase.certifications ?? []),
          ...(phase.practical_projects ?? (phase.practical_project ? [phase.practical_project] : []))
            .map((project) => project.project_title),
        ]));
        if (!items.has(itemId)) return;
        const next = { ...completedItems, [itemId]: !completedItems[itemId] };
        const fraction = [...items].filter((id) => next[id]).length / items.size;
        const score = base === null ? null : Math.round((base + fraction * (100 - base)) * 10) / 10;
        const updated = { ...roadmap, completed_items: next, readiness_score: score,
          job_readiness_percentage: score ?? undefined };
        set((state) => ({
          roadmap: updated,
          roadmapsByMajor: { ...state.roadmapsByMajor, [majorId]: updated },
          completedItems: next,
          dynamicReadinessScore: score ?? 0,
        }));

        progressQueue = progressQueue.then(async () => {
          if (get().profile?.student_id !== studentId) return;
          const saved = await ApiService.saveRoadmapProgress(studentId, majorId, next);
          if (saved || get().roadmapsByMajor[majorId] !== updated) return;
          const current = await ApiService.getSavedRoadmap(studentId, majorId);
          if (!current || get().profile?.student_id !== studentId || get().roadmapsByMajor[majorId] !== updated) return;
          set((state) => ({
            roadmapsByMajor: { ...state.roadmapsByMajor, [majorId]: current },
            ...(state.roadmap?.target_major_id === majorId ? {
              roadmap: current,
              completedItems: current.completed_items ?? {},
              dynamicReadinessScore: current.readiness_score ?? 0,
            } : {}),
          }));
        }).catch(() => undefined);
      },

      resetAll: () => {
        if (typeof window !== "undefined") {
          try {
            localStorage.removeItem("majormatch-profile-storage");
          } catch (_) {}
        }
        set({
          profile: null,
          uploadedFileName: null,
          analysisResult: null,
          analysisStudentId: null,
          selectedMajor: null,
          roadmap: null,
          roadmapsByMajor: {},
          completedItems: {},
          dynamicReadinessScore: 0,
          isAnalyzing: false,
          isGeneratingRoadmap: false,
          isUploading: false,
          riasecScores: {},
          riasecAnswers: {},
          selectedCareerTags: []
        });
      },

      uploadTranscriptAction: async (file: File) => {
        const startedProfile = get().profile;
        set({ isUploading: true });
        try {
          const studentId = get().profile?.student_id;
          if (!studentId) throw new Error("Vui lòng đăng nhập trước khi tải bảng điểm.");
          const res = await ApiService.parseTranscript(file, studentId);
          const profileData = res.profile_data || res.profile;

          if (profileData && studentId) {
            profileData.student_id = studentId;
          }
          if (get().profile !== startedProfile) return;

          set({
            profile: profileData,
            uploadedFileName: file.name,
            isUploading: false,
            analysisResult: null,
            analysisStudentId: null,
            selectedMajor: null,
            roadmap: null,
            roadmapsByMajor: {},
            completedItems: {},
            dynamicReadinessScore: 0
          });
        } catch (err) {
          console.error("uploadTranscriptAction error:", err);
          if (get().profile === startedProfile) set({ isUploading: false });
          throw err;
        }
      },

      calculateMatchAction: async () => {
        const state = get();
        if (!state.profile?.student_id) throw new Error("Vui lòng đăng nhập trước khi phân tích.");
        if (Object.keys(state.riasecAnswers || {}).length !== 10) throw new Error("Vui lòng trả lời đủ 10 câu hỏi khảo sát.");
        if (state.selectedCareerTags.length === 0) throw new Error("Vui lòng chọn ít nhất một lĩnh vực quan tâm.");
        set({ isAnalyzing: true });
        try {
          const s = state.riasecScores || {};
          const hollandScores: HollandScores = {
            realistic: Number(s.r ?? s.R),
            investigative: Number(s.i ?? s.I),
            artistic: Number(s.a ?? s.A),
            social: Number(s.s ?? s.S),
            enterprising: Number(s.e ?? s.E),
            conventional: Number(s.c ?? s.C)
          };
          if (Object.values(hollandScores).some((score) => !Number.isFinite(score))) throw new Error("Điểm khảo sát chưa hợp lệ. Vui lòng kiểm tra câu trả lời.");

          const coursesInput: CourseInputAssessment[] = (state.profile?.courses || [])
            .filter((course) => Number.isFinite(course.grade_point ?? course.point_grade))
            .map((course) => ({
              course_code: course.course_code,
              grade_point: Number(course.grade_point ?? course.point_grade)
            }));

          const studentId = state.profile.student_id;

          const payload: CalculateMatchRequest & { student_id?: string; detected_skills?: string[] } = {
            student_id: studentId,
            holland_scores: hollandScores,
            target_career_tags: state.selectedCareerTags,
            courses: coursesInput,
            detected_skills: state.profile?.detected_skills || []
          };
          const requestSnapshot = JSON.stringify({
            studentId,
            riasecAnswers: state.riasecAnswers,
            selectedCareerTags: state.selectedCareerTags,
            courses: coursesInput,
            detectedSkills: payload.detected_skills,
          });

          const res = await ApiService.calculateMatch(payload);
          const latestState = get();
          const latestSnapshot = JSON.stringify({
            studentId: latestState.profile?.student_id,
            riasecAnswers: latestState.riasecAnswers,
            selectedCareerTags: latestState.selectedCareerTags,
            courses: (latestState.profile?.courses || [])
              .filter((course) => Number.isFinite(course.grade_point ?? course.point_grade))
              .map((course) => ({
                course_code: course.course_code,
                grade_point: Number(course.grade_point ?? course.point_grade)
              })),
            detectedSkills: latestState.profile?.detected_skills || [],
          });
          if (latestSnapshot !== requestSnapshot) {
            throw new Error("Thông tin khảo sát đã thay đổi trong lúc phân tích. Hãy chạy lại để nhận kết quả đúng với lựa chọn hiện tại.");
          }
          const enrichedMatches = res.top_matches || res.top_recommendations || [];

          const enrichedResult: CalculateMatchResponse = {
            ...res,
            top_matches: enrichedMatches,
            top_recommendations: enrichedMatches
          };

          const topMajor = enrichedMatches[0] || null;

          set({
            analysisResult: enrichedResult,
            analysisStudentId: studentId,
            selectedMajor: topMajor,
            roadmap: null,
            roadmapsByMajor: {},
            completedItems: {},
            dynamicReadinessScore: topMajor?.match_percentage ?? 0,
            isAnalyzing: false
          });
        } catch (err) {
          console.error("calculateMatchAction error:", err);
          set({ isAnalyzing: false });
          throw err;
        }
      },

      generateRoadmapAction: async () => {
        const currentState = get();
        if (!currentState.profile?.student_id || !currentState.selectedMajor) throw new Error("Vui lòng chọn chuyên ngành từ kết quả của bạn trước.");
        set({ isGeneratingRoadmap: true });
        try {
          const state = get();
          const studentId = state.profile?.student_id;
          const selectedMajor = state.selectedMajor;
          if (!studentId || !selectedMajor) throw new Error("Vui lòng chọn chuyên ngành từ kết quả của bạn trước.");
          const targetMajorId = selectedMajor.major_id;
          const cohortMatch = studentId.match(/^(\d{2})[A-Z]{2,4}\d+$/i);
          if (!cohortMatch) throw new Error("Không xác định được khóa VKU từ mã sinh viên; vui lòng kiểm tra hồ sơ.");
          const curriculumCohortYear = 2000 + Number(cohortMatch[1]);
          const missingSkills =
            state.selectedMajor?.skill_gap?.missing_skills ||
            state.analysisResult?.skill_breakdown?.missing_skills ||
            [];
          const completedCodes = (state.profile?.courses || [])
            .filter((course) => (course.grade_point ?? course.point_grade ?? 0) > 0)
            .map((course) => course.course_code);
          const initialReadiness =
            state.selectedMajor?.match_percentage ??
            state.selectedMajor?.match_score;

          const res = await ApiService.generateRoadmap({
            student_id: studentId,
            curriculum_cohort_year: curriculumCohortYear,
            target_major_id: targetMajorId,
            missing_skills: missingSkills,
            completed_course_codes: completedCodes,
            cumulative_gpa: state.profile?.cumulative_gpa ?? null,
            initial_readiness_score: initialReadiness
          });

          if (get().profile !== state.profile) return;
          const startingScore = res.readiness_score ?? res.job_readiness_percentage ?? 0;

          const updatedRoadmaps = {
            ...(state.roadmapsByMajor || {}),
            [targetMajorId]: res
          };

          const stillSelected = get().selectedMajor?.major_id === targetMajorId;
          set({
            roadmapsByMajor: updatedRoadmaps,
            isGeneratingRoadmap: false,
            ...(stillSelected ? { roadmap: res, dynamicReadinessScore: startingScore, completedItems: res.completed_items ?? {} } : {}),
          });
        } catch (err) {
          console.error("generateRoadmapAction error:", err);
          set({ isGeneratingRoadmap: false });
          throw err;
        }
      },

      loadSavedRoadmapAction: async (studentId?: string) => {
        if (!studentId) return false;
        const profile = get().profile;
        try {
          const roadmaps = await ApiService.getSavedRoadmaps(studentId);
          if (!roadmaps || get().profile !== profile || profile?.student_id !== studentId) return false;
          const byMajor = roadmapIndex(roadmaps);
          const major = get().selectedMajor;
          const active = major ? byMajor[major.major_id] ?? null : roadmaps[0] ?? null;
          set({ roadmapsByMajor: byMajor, roadmap: active, completedItems: active?.completed_items ?? {},
            dynamicReadinessScore: active?.readiness_score ?? 0 });
          return roadmaps.length > 0;
        } catch {
          return false;
        }
      },

      loadSavedAssessmentAction: async (studentId: string = "SV-2025001") => {
        try {
          const saved = await ApiService.getSavedAssessment(studentId);
          if (saved && (saved.top_matches || saved.top_recommendations)) {
            const enrichedMatches = saved.top_matches || saved.top_recommendations || [];

            const enrichedResult: CalculateMatchResponse = {
              ...saved,
              top_matches: enrichedMatches,
              top_recommendations: enrichedMatches
            };

            set((state) => ({
              analysisResult: enrichedResult,
              analysisStudentId: studentId,
              selectedMajor: state.selectedMajor || enrichedMatches[0] || null,
              isAnalyzing: false
            }));
            return true;
          }
          return false;
        } catch {
          return false;
        }
      },

      loadAndSyncAllDataAction: async (studentId?: string) => {
        if (!studentId) return false;
        const snapshot = get();
        try {
          const saved = await ApiService.getUserFullState(studentId);
          if (!saved || get().profile !== snapshot.profile || snapshot.profile?.student_id !== studentId) return false;
          const result: CalculateMatchResponse | null = saved.assessment?.assessment ?? null;
          const matches = result?.top_matches ?? result?.top_recommendations ?? [];
          const roadmaps = (saved.roadmaps ?? (saved.roadmap ? [saved.roadmap] : [])) as RoadmapGenerationResponse[];
          const byMajor = roadmapIndex(roadmaps);
          const selected = matches.find((item) => item.career_tag_id && item.career_tag_id === snapshot.selectedMajor?.career_tag_id)
            ?? matches[0] ?? null;
          const active = selected ? byMajor[selected.major_id] ?? null : roadmaps[0] ?? null;
          const survey = saved.riasec_survey;
          const profile = saved.profile ? { ...snapshot.profile, ...saved.profile } : snapshot.profile;
          set({ profile, riasecAnswers: survey?.answers ?? snapshot.riasecAnswers,
            riasecScores: survey?.scores ?? snapshot.riasecScores,
            selectedCareerTags: result?.selected_career_tags ?? snapshot.selectedCareerTags,
            analysisResult: result ? { ...result, top_matches: matches, top_recommendations: matches } : null,
            analysisStudentId: result ? studentId : null, selectedMajor: selected,
            roadmap: active, roadmapsByMajor: byMajor, completedItems: active?.completed_items ?? {},
            dynamicReadinessScore: active?.readiness_score ?? 0 });
          return true;
        } catch {
          return false;
        }
      }
    }),
    {
      name: "majormatch-profile-storage",
      onRehydrateStorage: () => (state) => {
        state?.setHasHydrated(true);
      },
      partialize: (state) => ({
        profile: state.profile,
        uploadedFileName: state.uploadedFileName,
        riasecScores: state.riasecScores,
        riasecAnswers: state.riasecAnswers,
        selectedCareerTags: state.selectedCareerTags,
        analysisResult: state.analysisResult,
        analysisStudentId: state.analysisStudentId,
        selectedMajor: state.selectedMajor,
        roadmap: state.roadmap,
        roadmapsByMajor: state.roadmapsByMajor,
        completedItems: state.completedItems,
        dynamicReadinessScore: state.dynamicReadinessScore
      })
    }
  )
);
