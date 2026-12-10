import { describe, expect, it } from "vitest";
import { CalculateMatchResponse } from "@/types/api";
import { isRecommendationSnapshotCurrent } from "@/modules/analytics/utils/recommendationSnapshot";

function resultFor(tags: string[]): CalculateMatchResponse {
  return {
    selected_career_tags: tags,
    recommendation_source: "AI-GENERATED",
    recommendation_model: "qwen2.5:7b-instruct-q4_k_m",
    academic_evidence_available: false,
    top_matches: tags.map((tag, rank) => ({
      major_id: tag === "mobile_dev" ? "SE_FULLSTACK" : tag.toUpperCase(),
      major_name: tag,
      career_tag_id: tag,
      career_tag_label: tag,
      match_percentage: 70 + rank,
      rank: rank + 1,
      description: `Ước lượng cho lĩnh vực ${tag} và chuyên ngành ${tag}, dựa trên câu trả lời khảo sát.`,
      recommendation_source: "AI-GENERATED",
      benchmark_source: "MAJOR_BENCHMARKS (backend)",
      required_skills: ["Python"],
      profile_unmatched_skills: null,
      radar_data: [{
        axis_name: "Core Technical",
        user_score: null,
        benchmark_score: 8,
        user_score_source: "NO_PROFILE_EVIDENCE",
      }],
    })),
    radar_chart_data: [],
    skill_breakdown: { mastered_skills: [], developing_skills: [], missing_skills: [] },
  };
}

describe("AI recommendation selection snapshot", () => {
  it("accepts exactly one result for each of three selected fields", () => {
    const selected = ["ai_engineer", "fullstack_dev", "devops_cloud"];
    expect(isRecommendationSnapshotCurrent(resultFor(selected), selected)).toBe(true);
  });

  it("rejects a legacy five-result or mismatched saved result", () => {
    const selected = ["ai_engineer", "fullstack_dev", "devops_cloud"];
    expect(isRecommendationSnapshotCurrent(resultFor([
      ...selected,
      "cyber_sec",
      "mobile_dev",
    ]), selected)).toBe(false);
  });

  it("rejects non-AI data and duplicate recommendation tags", () => {
    const selected = ["fullstack_dev", "mobile_dev"];
    const legacy = resultFor(selected);
    expect(isRecommendationSnapshotCurrent({ ...legacy, recommendation_source: "MOCK" }, selected)).toBe(false);
    expect(isRecommendationSnapshotCurrent({
      ...legacy,
      top_matches: [legacy.top_matches[0], { ...legacy.top_matches[1], career_tag_id: "fullstack_dev" }],
    }, selected)).toBe(false);
  });
});
