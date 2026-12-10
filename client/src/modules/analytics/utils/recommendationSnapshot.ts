import { CalculateMatchResponse } from "@/types/api";

export function isRecommendationSnapshotCurrent(
  result: CalculateMatchResponse | null | undefined,
  selectedCareerTags: string[],
): boolean {
  if (!result || selectedCareerTags.length === 0 || result.recommendation_source !== "AI-GENERATED") return false;
  if (!result.recommendation_model?.trim()) return false;

  const selected = new Set(selectedCareerTags);
  const returnedTags = result.selected_career_tags;
  const recommendations = result.top_matches;

  if (selected.size !== selectedCareerTags.length || !returnedTags || !recommendations) return false;
  if (returnedTags.length !== selectedCareerTags.length || recommendations.length !== selectedCareerTags.length) return false;
  if (new Set(returnedTags).size !== selected.size || returnedTags.some((tag) => !selected.has(tag))) return false;

  const recommendationTags = recommendations.map((item) => item.career_tag_id);
  if (recommendationTags.some((tag) => !tag || !selected.has(tag))) return false;
  if (new Set(recommendationTags).size !== selected.size) return false;

  return recommendations.every((item) => {
    const explanation = item.description?.trim();
    const explanationContextIsCurrent =
      typeof explanation === "string" &&
      typeof item.career_tag_label === "string" &&
      item.career_tag_label.trim().length > 0 &&
      explanation.toLocaleLowerCase().includes(item.career_tag_label.toLocaleLowerCase()) &&
      explanation.toLocaleLowerCase().includes(item.major_name.toLocaleLowerCase());

    return (
      item.recommendation_source === "AI-GENERATED" &&
      typeof item.major_id === "string" && item.major_id.length > 0 &&
      Number.isFinite(item.match_percentage) && item.match_percentage >= 0 && item.match_percentage <= 100 &&
      explanationContextIsCurrent &&
      typeof item.benchmark_source === "string" && item.benchmark_source.trim().length > 0 &&
      Array.isArray(item.required_skills) && item.required_skills.length > 0 &&
      Array.isArray(item.radar_data) && item.radar_data.length > 0 &&
      item.radar_data.every((axis) =>
        typeof (axis.axis_name || axis.axis) === "string" &&
        Number.isFinite(axis.benchmark_score) && axis.benchmark_score >= 0 && axis.benchmark_score <= 10 &&
        (axis.user_score == null || (Number.isFinite(axis.user_score) && axis.user_score >= 0 && axis.user_score <= 10)),
      )
    );
  });
}
