import { expect, test, type Page } from "@playwright/test";

const studentId = "23IT999";
const major = {
  major_id: "CS_DATA_AI",
  major_name: "AI & Data Science Specialist",
  career_tag_id: "ai_engineer",
  career_tag_label: "AI & Data Science",
  recommendation_source: "AI-GENERATED",
  match_percentage: 84,
  match_score: 84,
  rank: 1,
  description: "AI & Data Science Specialist phù hợp với hướng AI & Data Science trong fixture kiểm thử.",
  benchmark_source: "Synthetic UI fixture",
  required_skills: ["Python", "PyTorch"],
  profile_unmatched_skills: ["PyTorch"],
  radar_data: [{ axis_name: "Machine Learning", user_score: 6, benchmark_score: 8 }],
  skill_gap: { mastered_skills: ["Python"], developing_skills: [], missing_skills: ["PyTorch"] },
};

const analysis = {
  recommendation_source: "AI-GENERATED",
  recommendation_model: "Synthetic UI fixture",
  analysis_basis: "test-only fixture",
  academic_evidence_available: true,
  selected_career_tags: ["ai_engineer"],
  top_matches: [major],
  top_recommendations: [major],
  radar_chart_data: major.radar_data,
  skill_breakdown: major.skill_gap,
};

const savedRoadmap = {
  status: "success",
  student_id: studentId,
  curriculum_cohort_year: 2023,
  target_major: major.major_name,
  target_major_id: major.major_id,
  readiness_score: 72,
  total_milestones: 1,
  semesters: [{
    phase_number: 1,
    phase_title: "Nền tảng",
    semester_name: "Nền tảng",
    target_focus: "Fixture kiểm thử giao diện",
    milestone_skills: ["Python"],
    recommended_courses: [],
    certifications: [],
    practical_projects: [],
  }],
};

async function seedSyntheticStudent(page: Page, includeRoadmap = false) {
  const user = {
    id: `std-${studentId}`,
    name: "Synthetic Learner",
    email: "test@example.test",
    studentId,
    role: "admin",
  };

  await page.addInitScript(({ seededUser, seededRoadmap, seededAnalysis, seededMajor }) => {
    localStorage.setItem("majormatch_auth_token", "synthetic-test-token");
    localStorage.setItem("majormatch_auth_user", JSON.stringify(seededUser));
    localStorage.setItem("majormatch-profile-storage", JSON.stringify({
      version: 0,
      state: {
        profile: {
          student_id: seededUser.studentId,
          full_name: seededUser.name,
          cumulative_gpa: null,
          total_credits: 0,
          courses: [],
          detected_skills: ["Python"],
        },
        selectedCareerTags: ["ai_engineer"],
        analysisResult: seededAnalysis,
        analysisStudentId: seededUser.studentId,
        selectedMajor: seededMajor,
        roadmap: seededRoadmap,
        roadmapsByMajor: seededRoadmap ? { [seededRoadmap.target_major_id]: seededRoadmap } : {},
        completedItems: {},
        dynamicReadinessScore: 72,
      },
    }));
  }, {
    seededUser: user,
    seededRoadmap: includeRoadmap ? savedRoadmap : null,
    seededAnalysis: analysis,
    seededMajor: major,
  });

  await page.route("**/api/v1/**", async (route) => {
    const { pathname } = new URL(route.request().url());
    if (pathname.startsWith("/api/v1/auth/me/")) {
      await route.fulfill({ json: { student_id: studentId, full_name: user.name, email: user.email, role: "admin" } });
      return;
    }
    if (pathname.startsWith("/api/v1/roadmaps/")) {
      await route.fulfill({ json: { roadmaps: [] } });
      return;
    }
    if (pathname === "/api/v1/roadmap/generate") {
      await route.fulfill({ status: 202, json: { job_id: "a".repeat(32) } });
      return;
    }
    if (pathname.startsWith("/api/v1/jobs/")) {
      await route.fulfill({ json: { status: "running" } });
      return;
    }
    await route.fulfill({ json: {} });
  });
}

test("result action distinguishes a saved roadmap from one that can be created", async ({ page }) => {
  await seedSyntheticStudent(page, true);
  await page.goto("/result");

  const action = page.getByRole("button", { name: "Xem lộ trình" });
  await expect(action).toBeVisible();
  await expect(action).toBeEnabled();
});

test("result action shows create and spinner while generation is pending", async ({ page }) => {
  await seedSyntheticStudent(page, false);
  await page.goto("/result");

  const createAction = page.getByRole("button", { name: "Tạo lộ trình" });
  await expect(createAction).toBeVisible();
  await expect(createAction).toBeEnabled();
  await createAction.click();

  const pendingAction = page.getByRole("button", { name: "Đang tạo lộ trình..." });
  await expect(pendingAction).toBeDisabled();
  await expect(pendingAction.locator("svg.animate-spin")).toBeVisible();
});

test("roadmap creation reports changing steps and elapsed wait", async ({ page }) => {
  await seedSyntheticStudent(page, false);
  await page.goto("/roadmap");

  const createAction = page.getByRole("button", { name: "Tạo lộ trình học tập" });
  await expect(createAction).toBeVisible();
  await createAction.click();

  const status = page.locator('button[disabled] [aria-live="polite"]');
  await expect(status).toHaveText("Đang kiểm tra khóa sinh viên…");
  await expect(status).toHaveText("Đang kiểm tra chương trình VKU cho Khóa 23…", { timeout: 5_000 });
  await expect(status).toHaveText("Đang chuẩn bị nội dung theo kỹ năng còn thiếu…", { timeout: 6_000 });
  await expect(status).toHaveText("Đang chờ Qwen tạo lộ trình chi tiết…", { timeout: 6_000 });
  await expect(page.getByText(/^Đã chờ \d+ giây$/)).toBeVisible();
});
