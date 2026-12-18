import { useEffect, useState } from "react";

// The roadmap API reports completion, not server-side substeps. These labels
// describe the expected workflow by elapsed time and never imply a percentage.
export function useRoadmapGenerationProgress(isGenerating: boolean, studentId?: string) {
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  useEffect(() => {
    if (!isGenerating) {
      setElapsedSeconds(0);
      return;
    }

    const startedAt = Date.now();
    const updateElapsed = () => {
      setElapsedSeconds(Math.floor((Date.now() - startedAt) / 1000));
    };

    updateElapsed();
    const intervalId = window.setInterval(updateElapsed, 1000);
    return () => window.clearInterval(intervalId);
  }, [isGenerating, studentId]);

  const cohortMatch = studentId?.match(/^(\d{2})[A-Z]{2,4}\d+$/i);
  const cohortLabel = cohortMatch ? `Khóa ${Number(cohortMatch[1])}` : null;

  let message = "Đang kiểm tra khóa sinh viên…";
  if (elapsedSeconds >= 2 && elapsedSeconds < 6) {
    message = cohortLabel
      ? `Đang kiểm tra chương trình VKU cho ${cohortLabel}…`
      : "Đang kiểm tra chương trình VKU phù hợp…";
  } else if (elapsedSeconds >= 6 && elapsedSeconds < 10) {
    message = "Đang chuẩn bị nội dung theo kỹ năng còn thiếu…";
  } else if (elapsedSeconds >= 10 && elapsedSeconds < 40) {
    message = "Đang chờ Qwen tạo lộ trình chi tiết…";
  } else if (elapsedSeconds >= 40) {
    message = "Yêu cầu vẫn đang xử lý; đang chờ máy chủ trả lộ trình…";
  }

  return { message, elapsedSeconds };
}
