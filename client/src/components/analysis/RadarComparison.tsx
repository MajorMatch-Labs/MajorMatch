"use client";

import React, { memo } from "react";
import {
  Radar,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  ResponsiveContainer,
  Tooltip,
  Legend,
} from "recharts";
import { RadarAxisItem } from "@/types/api";
import { useRadarMetrics } from "@/modules/analytics/hooks/useRadarMetrics";
import { useReducedMotion } from "@/modules/analytics/hooks/useReducedMotion";
import { RadarTooltip } from "@/modules/analytics/components/RadarTooltip";
import {
  RADAR_ANIMATION_CONFIG,
  RADAR_THEME_TOKENS,
} from "@/modules/analytics/constants/radarConfig";

interface RadarComparisonProps {
  data: RadarAxisItem[];
  majorName: string;
  benchmarkSource?: string;
}

const BaseRadarComparison: React.FC<RadarComparisonProps> = ({ data, majorName, benchmarkSource }) => {
  // Toi uu hoa memoization qua custom hook useRadarMetrics
  const { transformedData, hasValidData, invalidAxisCount } = useRadarMetrics(data);
  const reducedMotion = useReducedMotion();
  const axesWithoutEvidence = transformedData.filter((axis) =>
    axis["Năng lực sinh viên hiện tại"] === null && axis.userScoreSource !== "INVALID_PROFILE_SCORE",
  ).length;
  const axesWithInvalidScores = transformedData.filter((axis) => axis.userScoreSource === "INVALID_PROFILE_SCORE").length;
  const axesNotFoundInProfile = transformedData.filter((axis) =>
    axis["Năng lực sinh viên hiện tại"] === 0 && axis.userScoreSource === "NOT_FOUND_IN_PROFILE",
  ).length;

  if (!hasValidData || transformedData.length === 0) {
    return (
      <div role="status" className="w-full h-[360px] flex items-center justify-center text-center text-slate-500 text-sm italic">
        Chưa có cấu hình trục chuẩn ngành để vẽ biểu đồ cho {majorName}
      </div>
    );
  }

  return (
    <div className="w-full space-y-3">
      {invalidAxisCount > 0 && (
        <p role="status" className="text-xs text-amber-600 dark:text-amber-400">
          Có {invalidAxisCount} trục không có chuẩn tham chiếu hợp lệ nên được ẩn.
        </p>
      )}
      {axesWithoutEvidence > 0 && (
        <p role="note" className="text-xs leading-5 text-slate-500 dark:text-slate-400">
          Biểu đồ vẫn hiển thị chuẩn ngành. Trục chưa có minh chứng được để trống, không quy thành điểm 0.
        </p>
      )}
      {axesWithInvalidScores > 0 && (
        <p role="status" className="text-xs leading-5 text-amber-700 dark:text-amber-300">
          {axesWithInvalidScores} điểm hồ sơ không hợp lệ đã được ẩn; chuẩn ngành vẫn được giữ trên biểu đồ.
        </p>
      )}
      {axesNotFoundInProfile > 0 && (
        <p role="note" className="text-xs leading-5 text-slate-500 dark:text-slate-400">
          Điểm 0 nghĩa là chưa tìm thấy kỹ năng liên quan trong hồ sơ đã cung cấp; không khẳng định bạn không có kỹ năng đó.
        </p>
      )}
      <div className="h-[260px] w-full sm:h-[360px]" aria-hidden="true">
      <ResponsiveContainer width="100%" height="100%">
        <RadarChart cx="50%" cy="50%" outerRadius="75%" data={transformedData}>
          <PolarGrid
            stroke={RADAR_THEME_TOKENS.AXIS_GRID.STROKE_COLOR}
            strokeDasharray="3 3"
          />
          <PolarAngleAxis
            dataKey="axis"
            tick={{
              fill: RADAR_THEME_TOKENS.AXIS_GRID.TEXT_COLOR,
              fontSize: RADAR_THEME_TOKENS.AXIS_GRID.FONT_SIZE,
              fontWeight: 500,
            }}
          />
          <PolarRadiusAxis
            angle={30}
            domain={[0, 10]}
            stroke={RADAR_THEME_TOKENS.AXIS_GRID.TICK_LINE_COLOR}
            tick={{ fill: "#64748b", fontSize: 9 }}
          />

          {/* Lớp 1: Chuẩn ngành yêu cầu */}
          <Radar
            name={RADAR_THEME_TOKENS.BENCHMARK_SERIES.NAME}
            dataKey="Chuẩn ngành yêu cầu"
            stroke={RADAR_THEME_TOKENS.BENCHMARK_SERIES.STROKE_COLOR}
            strokeWidth={RADAR_THEME_TOKENS.BENCHMARK_SERIES.STROKE_WIDTH}
            strokeDasharray="4 4"
            fill={RADAR_THEME_TOKENS.BENCHMARK_SERIES.FILL_COLOR}
            fillOpacity={RADAR_THEME_TOKENS.BENCHMARK_SERIES.FILL_OPACITY}
            isAnimationActive={RADAR_ANIMATION_CONFIG.IS_ANIMATION_ACTIVE && !reducedMotion}
            animationDuration={RADAR_ANIMATION_CONFIG.ANIMATION_DURATION_MS}
            animationEasing={RADAR_ANIMATION_CONFIG.ANIMATION_EASING}
          />

          {/* Lớp 2: Năng lực sinh viên hiện tại */}
          <Radar
            name="Năng lực ghi nhận từ hồ sơ"
            dataKey="Năng lực sinh viên hiện tại"
            stroke={RADAR_THEME_TOKENS.USER_SERIES.STROKE_COLOR}
            strokeWidth={RADAR_THEME_TOKENS.USER_SERIES.STROKE_WIDTH}
            fill={RADAR_THEME_TOKENS.USER_SERIES.FILL_COLOR}
            fillOpacity={RADAR_THEME_TOKENS.USER_SERIES.FILL_OPACITY}
            isAnimationActive={RADAR_ANIMATION_CONFIG.IS_ANIMATION_ACTIVE && !reducedMotion}
            animationDuration={RADAR_ANIMATION_CONFIG.ANIMATION_DURATION_MS}
            animationEasing={RADAR_ANIMATION_CONFIG.ANIMATION_EASING}
          />

          {/* Tooltip tùy chỉnh giàu tính tương tác */}
          <Tooltip content={<RadarTooltip />} />

          <Legend
            wrapperStyle={{
              paddingTop: "12px",
              fontSize: "12px",
            }}
          />
        </RadarChart>
      </ResponsiveContainer>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs text-slate-700 dark:text-slate-300 [&_td]:px-1 [&_th]:px-1 sm:[&_td]:px-2 sm:[&_th]:px-2">
          <caption className="pb-2 text-left font-medium">So sánh năng lực — {majorName} (thang 10){benchmarkSource ? ` · ${benchmarkSource}` : ""}</caption>
          <thead><tr>
            <th scope="col" className="p-2">Trục năng lực</th>
            <th scope="col" className="p-2">Hiện tại</th>
            <th scope="col" className="p-2">Chuẩn ngành</th>
            <th scope="col" className="p-2">Chênh lệch</th>
          </tr></thead>
          <tbody>{transformedData.map((axis, index) => (
            <tr key={`${axis.axis}-${index}`} className="border-t border-slate-200 dark:border-slate-800">
              <th scope="row" className="p-2 font-medium">{axis.axis}</th>
              <td className="p-2">{axis["Năng lực sinh viên hiện tại"] ?? "Chưa có minh chứng"}</td>
              <td className="p-2">{axis["Chuẩn ngành yêu cầu"]}</td>
              <td className="p-2">{axis.delta === null ? "—" : `${axis.delta > 0 ? "+" : ""}${axis.delta}`}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>
    </div>
  );
};

/**
 * Custom Props Comparator cho React.memo:
 * Chống re-render thừa nếu danh sách trục và tên ngành không thay đổi
 */
function areRadarPropsEqual(
  prevProps: RadarComparisonProps,
  nextProps: RadarComparisonProps
): boolean {
  if (prevProps.majorName !== nextProps.majorName) return false;
  if (prevProps.benchmarkSource !== nextProps.benchmarkSource) return false;
  if (prevProps.data === nextProps.data) return true;
  if (prevProps.data.length !== nextProps.data.length) return false;

  return prevProps.data.every((item, idx) => {
    const nextItem = nextProps.data[idx];
    if (item == null || nextItem == null) return item === nextItem;
    return (
      item.axis_name === nextItem.axis_name &&
      item.axis === nextItem.axis &&
      item.user_score === nextItem.user_score &&
      item.benchmark_score === nextItem.benchmark_score &&
      item.user_score_source === nextItem.user_score_source
    );
  });
}

export const RadarComparison = memo(BaseRadarComparison, areRadarPropsEqual);
