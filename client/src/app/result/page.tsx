"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Loader2, Sparkles } from "lucide-react";
import { useProfileStore } from "@/stores/useProfileStore";
import { useAuthStore } from "@/stores/useAuthStore";
import { MOCK_SKILL_GAP_ANALYSIS } from "@/services/mockData";
import { MajorMatchRankItem } from "@/types/api";
import { MajorCard } from "@/components/analysis/MajorCard";
import { RadarComparison } from "@/components/analysis/RadarComparison";
import { SkillBreakdown } from "@/components/analysis/SkillBreakdown";
import { XaiExplanationCard } from "@/components/analysis/XaiExplanationCard";
import { isRecommendationSnapshotCurrent } from "@/modules/analytics/utils/recommendationSnapshot";

export default function ResultPage() {
  const router = useRouter();
  const { user, isAuthenticated } = useAuthStore();
  const {
    analysisResult, analysisStudentId, selectedMajor, isAnalyzing, isGeneratingRoadmap, hasHydrated,
    roadmap, roadmapsByMajor, selectedCareerTags, setSelectedMajor,
    generateRoadmapAction, loadAndSyncAllDataAction,
  } = useProfileStore();
  const [demoMode, setDemoMode] = useState(false);
  const [routeReady, setRouteReady] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [demoMajor, setDemoMajor] = useState<MajorMatchRankItem | null>(null);
  const [roadmapError, setRoadmapError] = useState<string | null>(null);

  useEffect(() => {
    setDemoMode(new URLSearchParams(window.location.search).get("demo") === "1");
    setRouteReady(true);
  }, []);

  useEffect(() => {
    if (!routeReady || demoMode || !hasHydrated || !isAuthenticated || !user?.studentId || (analysisResult && analysisStudentId === user.studentId)) return;
    let active = true;
    setIsSyncing(true);
    loadAndSyncAllDataAction(user.studentId).finally(() => { if (active) setIsSyncing(false); });
    return () => { active = false; };
  }, [routeReady, demoMode, hasHydrated, isAuthenticated, user?.studentId, analysisResult, analysisStudentId, loadAndSyncAllDataAction]);

  const storedResult = isAuthenticated && analysisStudentId === user?.studentId ? analysisResult : null;
  const hasCurrentSnapshot = demoMode || isRecommendationSnapshotCurrent(storedResult, selectedCareerTags || []);
  const hasStaleResult = !demoMode && Boolean(storedResult) && !hasCurrentSnapshot;
  const currentResult = demoMode ? MOCK_SKILL_GAP_ANALYSIS : hasCurrentSnapshot ? storedResult : null;
  const recommendations = currentResult?.top_matches || currentResult?.top_recommendations || [];
  const selectedRecommendation = selectedMajor
    ? recommendations.find((major) => major.career_tag_id && selectedMajor.career_tag_id
      ? major.career_tag_id === selectedMajor.career_tag_id
      : major.major_id === selectedMajor.major_id)
    : null;
  const currentMajor = demoMode ? demoMajor || recommendations[0] : selectedRecommendation || recommendations[0];

  if (!routeReady || !hasHydrated || isSyncing || isAnalyzing) {
    return <div className="flex min-h-[50vh] items-center justify-center gap-3 text-sm text-slate-600 dark:text-slate-300" role="status"><Loader2 className="h-5 w-5 animate-spin text-indigo-600" />Đang tải kết quả...</div>;
  }

  if (hasStaleResult) {
    return (
      <div className="mx-auto flex min-h-[50vh] max-w-xl flex-col items-center justify-center gap-4 px-6 text-center">
        <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300"><Sparkles className="h-8 w-8" /></span>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Kết quả cần được phân tích lại</h1>
        <p className="text-base leading-7 text-slate-600 dark:text-slate-300">Kết quả đã lưu chưa khớp lĩnh vực bạn chọn hoặc phần giải thích chưa xác nhận đúng lĩnh vực và chuyên ngành. Để tránh hiện nội dung cũ hay sai ngữ cảnh, hãy chạy phân tích lại.</p>
        <Link href="/upload" className="inline-flex min-h-12 items-center justify-center rounded-xl bg-indigo-600 px-5 py-3 font-semibold text-white hover:bg-indigo-700">Quay lại khảo sát</Link>
      </div>
    );
  }

  if (!currentResult || !currentMajor) {
    return (
      <div className="mx-auto flex min-h-[50vh] max-w-xl flex-col items-center justify-center gap-4 px-6 text-center">
        <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-indigo-100 text-indigo-600 dark:bg-indigo-950 dark:text-indigo-300"><Sparkles className="h-8 w-8" /></span>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Chưa có kết quả của bạn</h1>
        <p className="text-base leading-7 text-slate-600 dark:text-slate-300">{isAuthenticated ? "Chọn lĩnh vực và hoàn thành khảo sát để tạo gợi ý chuyên ngành." : "Đăng nhập và hoàn thành khảo sát để nhận gợi ý dựa trên thông tin của bạn."}</p>
        <div className="flex flex-col gap-3 sm:flex-row">
          <Link href="/upload" className="inline-flex min-h-12 items-center justify-center rounded-xl bg-indigo-600 px-5 py-3 font-semibold text-white hover:bg-indigo-700">Bắt đầu khảo sát</Link>
          <Link href="/result?demo=1" className="inline-flex min-h-12 items-center justify-center rounded-xl border border-slate-300 px-5 py-3 font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-200">Xem báo cáo minh họa</Link>
        </div>
      </div>
    );
  }

  const currentScore = currentMajor.match_percentage ?? currentMajor.match_score;
  const savedRoadmapForMajor = roadmapsByMajor?.[currentMajor.major_id];
  const currentRoadmap = !demoMode && Boolean(
    (savedRoadmapForMajor?.semesters?.length ?? 0) > 0 ||
    (roadmap &&
      (roadmap.target_major_id === currentMajor.major_id || roadmap.target_major === currentMajor.major_name) &&
      (roadmap.semesters?.length ?? 0) > 0)
  );
  const requiredSkills = currentMajor.required_skills || [];
  const profileUnmatchedSkills = currentMajor.profile_unmatched_skills;

  const handleRoadmap = async () => {
    setRoadmapError(null);
    if (isGeneratingRoadmap) return;
    if (currentRoadmap) { router.push("/roadmap"); return; }
    try {
      await generateRoadmapAction();
      router.push("/roadmap");
    } catch (error) {
      setRoadmapError(error instanceof Error ? error.message : "Chưa thể tạo lộ trình. Vui lòng thử lại.");
    }
  };

  return (
    <div className="space-y-8 py-4">
      {demoMode && (
        <div role="note" className="flex flex-col gap-3 rounded-xl border-2 border-amber-300 bg-amber-50 p-5 text-amber-950 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-100 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm leading-6"><strong>Dữ liệu minh họa.</strong> Những điểm số và kỹ năng dưới đây thuộc hồ sơ mẫu, không phải kết quả của bạn.</p>
          <Link href="/upload" className="shrink-0 font-semibold underline underline-offset-4">Làm khảo sát của tôi</Link>
        </div>
      )}
      {!demoMode && currentResult.recommendation_source === "AI-GENERATED" && (
        <div role="note" className="rounded-xl border border-indigo-200 bg-indigo-50 p-4 text-sm text-indigo-950 dark:border-indigo-800 dark:bg-indigo-950 dark:text-indigo-100">
          <p className="font-semibold">Gợi ý được tạo bởi {currentResult.recommendation_model || "mô hình AI"}.</p>
          <p className="mt-1">Căn cứ: {currentResult.analysis_basis || "khảo sát và lĩnh vực đã chọn"}. Điểm phần trăm là ước lượng do AI tạo, không phải xác suất đã hiệu chuẩn.</p>
        </div>
      )}
      {!demoMode && currentResult.academic_evidence_available === false && <p className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200">Chưa có minh chứng môn học hoặc kỹ năng từ CV. Gợi ý chỉ dựa trên câu trả lời RIASEC và các lĩnh vực bạn đã chọn; hệ thống chưa kết luận khoảng kỹ năng.</p>}

      <header>
        <p className="text-sm font-semibold text-indigo-600 dark:text-indigo-400">Bước 2 / 3 · Khám phá kết quả</p>
        <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">Các hướng chuyên ngành để bạn tham khảo</h1>
        <p className="mt-2 max-w-3xl text-base leading-7 text-slate-600 dark:text-slate-300">Kết quả chỉ gồm các lĩnh vực bạn đã chọn. Qwen xếp hạng và giải thích dựa trên dữ liệu khảo sát cùng minh chứng bạn cung cấp.</p>
      </header>

      <div className="grid gap-6 lg:grid-cols-12">
        <section className="space-y-3 lg:col-span-5" aria-label="Các chuyên ngành gợi ý">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">So sánh chuyên ngành ({demoMode ? "minh họa" : `${recommendations.length}/${selectedCareerTags.length} đã chọn`})</h2>
          {recommendations.map((major) => (
            <MajorCard key={major.career_tag_id || major.major_id} major={major} isSelected={currentMajor.career_tag_id && major.career_tag_id ? currentMajor.career_tag_id === major.career_tag_id : currentMajor.major_id === major.major_id} onSelect={(next) => demoMode ? setDemoMajor(next) : setSelectedMajor(next)} />
          ))}
        </section>
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 lg:col-span-7" aria-label="So sánh năng lực">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">Năng lực theo chương trình tham chiếu: {currentMajor.major_name}</h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{currentMajor.career_tag_label ? `Hướng bạn chọn: ${currentMajor.career_tag_label}. ` : ""}So sánh năng lực hiện tại với mức tham chiếu của chương trình.</p>
            </div>
            {currentScore !== undefined && <span className="rounded-lg bg-indigo-50 px-3 py-2 text-sm font-bold text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">{demoMode ? `${currentScore}% điểm khớp` : `AI ước lượng ${currentScore}%`}</span>}
          </div>
          <RadarComparison
            data={currentMajor.radar_data || []}
            majorName={currentMajor.major_name}
            benchmarkSource={currentMajor.benchmark_source}
          />
        </section>
      </div>

      {currentMajor.xai_explanation ? <XaiExplanationCard explanation={currentMajor.xai_explanation} majorName={currentMajor.major_name} matchPercentage={currentScore ?? 0} /> : currentMajor.description ? (
        <section aria-label="Giải thích gợi ý AI" className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="font-bold text-slate-900 dark:text-white">Vì sao AI gợi ý hướng này?</h2>
          {currentMajor.career_tag_label && <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">Lĩnh vực bạn đã chọn: {currentMajor.career_tag_label}</p>}
          {currentMajor.recommendation_scope_note && (
            <p role="note" className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm leading-6 text-amber-950 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100">
              <strong>Giới hạn danh mục:</strong> {currentMajor.recommendation_scope_note}
              {currentMajor.recommendation_scope_note_en && (
                <span lang="en" className="text-xs text-slate-600 dark:text-slate-300"> ({currentMajor.recommendation_scope_note_en})</span>
              )}
            </p>
          )}
          <p className="mt-3 text-sm leading-7 text-slate-700 dark:text-slate-200">{currentMajor.description}</p>
        </section>
      ) : <p className="rounded-xl border border-slate-200 bg-white p-5 text-sm text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">Chưa có phần giải thích chi tiết cho ngành này.</p>}
      <section aria-label="Kỹ năng theo chuyên ngành" className="space-y-3">
        <h2 className="text-base font-bold text-slate-900 dark:text-white">Kỹ năng của {currentMajor.major_name}</h2>
        {requiredSkills.length ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <p className="text-sm leading-6 text-slate-600 dark:text-slate-300">
              Kỹ năng tham chiếu lấy từ {currentMajor.benchmark_source || "cấu hình ngành hiện có"}.
              {currentMajor.benchmark_source_en && (
                <span lang="en" className="text-xs text-slate-500 dark:text-slate-400"> ({currentMajor.benchmark_source_en})</span>
              )}{" "}“Chưa thấy minh chứng” chỉ mô tả hồ sơ đã gửi, không kết luận bạn không có kỹ năng đó.
            </p>
            <ul className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {requiredSkills.map((skill) => {
                const evidenceUnavailable = profileUnmatchedSkills == null;
                const notFound = profileUnmatchedSkills?.includes(skill) ?? false;
                const status = evidenceUnavailable ? "Chưa có dữ liệu đối chiếu" : notFound ? "Chưa thấy minh chứng" : "Có minh chứng trong hồ sơ";
                return (
                  <li key={skill} className="flex min-h-12 items-center justify-between gap-3 rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700">
                    <span className="font-medium text-slate-900 dark:text-white">{skill}</span>
                    <span className={`shrink-0 text-right text-xs ${evidenceUnavailable || notFound ? "text-slate-500 dark:text-slate-400" : "text-emerald-700 dark:text-emerald-300"}`}>{status}</span>
                  </li>
                );
              })}
            </ul>
          </div>
        ) : currentMajor.skill_gap ? <SkillBreakdown skillGap={currentMajor.skill_gap} /> : <p className="rounded-xl border border-slate-200 p-5 text-sm text-slate-600 dark:border-slate-800 dark:text-slate-300">Chưa có danh sách kỹ năng tham chiếu cho ngành này.</p>}
      </section>

      <div className="flex flex-col gap-4 rounded-2xl border border-indigo-200 bg-indigo-50 p-6 dark:border-indigo-800 dark:bg-indigo-950 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white">Bạn muốn tìm hiểu sâu hơn?</h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            {demoMode
              ? "Hoàn thành khảo sát để tạo lộ trình từ dữ liệu của bạn."
              : currentRoadmap
              ? "Lộ trình đã lưu của ngành này sẵn sàng để xem."
              : "AI xây dựng lộ trình theo các giai đoạn phát triển năng lực cho ngành này."}
          </p>
        </div>
        {demoMode ? (
          <Link
            href="/upload"
            className="inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 font-semibold text-white hover:bg-indigo-700"
          >
            Bắt đầu khảo sát <ArrowRight className="h-4 w-4" />
          </Link>
        ) : (
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <button
              type="button"
              disabled={isGeneratingRoadmap}
              onClick={handleRoadmap}
              aria-live={isGeneratingRoadmap ? "polite" : undefined}
              aria-atomic={isGeneratingRoadmap ? "true" : undefined}
              className="inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isGeneratingRoadmap ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                  <span>Đang tạo lộ trình...</span>
                </>
              ) : (
                <>
                  <span>{currentRoadmap ? "Xem lộ trình" : "Tạo lộ trình"}</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </>
              )}
            </button>
          </div>
        )}
      </div>
      {roadmapError && <p role="alert" className="text-sm text-rose-600 dark:text-rose-400">{roadmapError}</p>}
    </div>
  );
}
