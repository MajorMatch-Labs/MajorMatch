# Feature Specification: AI Recommendations and Per-Major Radar

**Status:** Draft — implementation contract for review; not an approval of Analytics scoring policy
**Scope:** `/result` recommendation cards, selected-major detail, skill evidence, and radar comparison
**Related requirements:** [Analytics UI PRD](./prd-analytics-ui.md) — ANA-UI-FR-02, AC01, AC02, AC04, AC05, AC08; decisions D01–D04
**Module:** Analytics (module owner: Ánh Vy)

## 1. Goal

After a learner selects career-interest tags, show one AI-generated major recommendation for each selected tag. Let the learner compare those recommendations and inspect the skills and per-major capability axes that explain the comparison.

This specification records the requested behavior and the current implementation contract. The PRD's unresolved decisions remain unresolved; this document does not certify that the configured scores or benchmarks are academically validated.

## 2. Terms and data meaning

- **Selected tag:** a unique career-interest tag submitted in the current analysis request.
- **AI estimate:** a model-generated match value from 0 to 100. It is an estimate for comparing the returned recommendations, not a calibrated probability or guarantee.
- **Academic evidence:** course/grade or detected-skill data submitted with the profile. Interest answers alone do not count as academic evidence for the radar.
- **Benchmark:** versioned international occupational-interest and skill references (such as O*NET RIASEC profiles and ESCO skill concepts) mapped to the product's major/axis IDs through a reviewed crosswalk. The current backend `MAJOR_BENCHMARKS` is legacy internal configuration and is not yet an international benchmark.
- **Unmatched skill:** a configured required skill not found in the supplied academic evidence. It describes the submitted profile and does not establish that the learner lacks the skill.

### Radar value semantics

| Input/evidence condition | `user_score` | Display meaning |
|---|---:|---|
| No academic evidence was submitted | `null` | “Chưa có minh chứng”; keep the benchmark axis visible and do not calculate a gap |
| Academic evidence exists and the configured axis skills have evidence | Derived value from the existing profile/course vector, in the 0–10 range | Evidence recorded in the supplied profile |
| Academic evidence exists but none of the configured skills for that axis was found | `0`, source `NOT_FOUND_IN_PROFILE` | Not found in the supplied profile; this is not a claim about the learner's actual ability |
| Axis configuration or score is invalid/unavailable | No user polygon value for that axis; report the partial/invalid state | Do not fabricate a score |

The zero-display rule above was requested for the current result experience. The existing Analytics PRD/guardrail says missing evidence must not be treated as zero and requires domain review. Keep that conflict visible as an open decision under §7 until the Analytics/domain owners resolve the wording and policy. No UI or report may present zero as proof of inability.

## 3. Functional requirements

### FR-01 — Match result count to selected tags

For a valid request containing `N` unique selected tags, return exactly `N` recommendations. Each recommendation must map to exactly one submitted tag; no unselected tag or extra recommendation may appear. The current endpoint accepts one to five unique tags.

Generate and validate one recommendation per selected tag, then aggregate the validated items. Do not ask the model to decide the output count for a multi-tag request. Retry a malformed/model-invalid item once; if it remains invalid, fail the whole analysis with the affected field identified. Never return partial success or fill missing items with mock data.

### FR-02 — Use the AI path without a mock success fallback

Live analysis must use the configured Qwen/Ollama model and identify the recommendation source and model in the response. Invalid model output, unavailable model service, or a response that cannot meet FR-01 must return an actionable error state. It must not silently replace the failed live response with mock recommendations.

An explicitly selected demo flow may use synthetic data only while visibly labeled as demo. Demo data must not be stored or presented as a live AI result.

### FR-03 — Keep card presentation compact and consistent

Each card shows the selected career-tag label as its primary identity, followed by the mapped university program as “Chương trình tham chiếu”, the AI estimate with its AI label, progress indicator, skill summary, and a clear selected/detail action. The longer AI explanation belongs in the selected-major detail area, not repeated as a paragraph in every card. Preserve the compact card treatment established in the prior result UI. If multiple selected tags map to the same program ID, keep one card per tag and make each card independently selectable; disclose that the benchmark and program roadmap are shared.

### FR-04 — Keep selected-major detail scoped to that major

Selecting a card updates the detail heading, AI estimate, explanation, required/unmatched skills, radar, and table from that same recommendation item. Switching majors must never reuse another card's radar or skill detail. The selection control must expose its selected state and work by keyboard.

### FR-05 — Show the per-major benchmark and evidence

Each recommendation carries its own `benchmark_source`, `required_skills`, `profile_unmatched_skills`, and `radar_data`. The target source is a pinned international reference release with an explicit major/axis crosswalk and attribution. Until that source data and crosswalk are imported and reviewed, label the legacy backend configuration as internal/unvalidated and do not call it an international standard. Display required/unmatched skills so a learner can see which configured evidence informed the comparison.

### FR-06 — Keep the radar visible when learner evidence is absent

When valid benchmark data exists, render the six configured capability axes for the selected major even if the learner has no academic evidence. The benchmark series remains visible. For absent profile evidence, the learner series is unknown (`null`), the chart/table says “Chưa có minh chứng,” and the gap is `—`.

When the profile contains academic evidence but an axis's configured skills are not found, render the requested zero point and show the disclosure from §2. Do not remove the entire chart merely because learner values are zero or unknown.

The numeric table is an accessible alternative using the same axis records as the chart. It includes the axis, current value, benchmark, and gap; unknown values use explicit text rather than an empty cell or fabricated zero.

### FR-07 — Reject stale recommendation snapshots

Treat a saved response as current only when its source/model, selected tag set, exact recommendation count, per-tag mapping, score, benchmark source, required skills, and radar records satisfy the current contract. A response from the older contract must be re-generated before it is shown as a current AI recommendation.

### FR-08 — Preserve evidence provenance

Label AI-generated explanation and estimate as AI-generated. Label benchmark configuration as configured reference data. Make no unsupported claim about score calibration, official curriculum status, employment outcomes, or validation by employers/university.

### FR-09 — Keep the explanation tied to the selected field and program

The explanation must be in Vietnamese and explicitly name both the selected career-tag label and the returned major name. It may cite only skills present in the submitted profile/course evidence. It must not use another recommendation's major or evidence. If the configured tag-to-major mapping is broad or not an exact specialization match, disclose that limitation instead of claiming the returned major is a dedicated program for the selected field.

For the current `mobile_dev` → `SE_FULLSTACK` mapping, show a deterministic scope note from the backend configuration alongside the AI explanation. The note is configuration provenance, not model-generated rationale.

### FR-10 — Preserve selected-field identity across result and roadmap views

When a recommendation has a `career_tag_id`, use that ID together with `major_id` as its UI identity. Result cards and roadmap selectors must not use `major_id` alone for React keys or selected-state comparison. This keeps two selected fields visible and independently selectable even when the current taxonomy maps them to the same university program. In that case, show the selected field as the item identity and the shared program as the reference; its configured benchmark and program-level roadmap may be shared. Do not create a separate score, benchmark, or roadmap for a field without a separately sourced configuration.

### FR-11 — Keep career references separate from VKU academic advising

Career-interest recommendations use the RIASEC framework and versioned international occupational/skills references with reviewed crosswalks. The current 10-question MajorMatch survey is project-authored and must not be described as a validated O*NET instrument. O*NET data describes the U.S. occupational taxonomy; ESCO is a European multilingual classification. Their scope and version must be disclosed. VKU curriculum documents must not enter career-tag taxonomy or benchmark prompts.

Roadmap generation and academic chat use only official VKU records for the requested/inferred cohort. Every course fact must retain its source URL and page/section. The 2023 IT engineering curriculum note at `backend-hpc/docs/VKU_2023_COURSE_EVIDENCE.md` supports only the two course rows listed there; it does not represent a complete curriculum or other cohorts. A course record in a learner profile can be submitted evidence, while a catalog row by itself is not proof of learner completion or mastery. Missing cohort sources must return an explicit error, not cross-cohort retrieval or generated course data.

## 4. Response contract

The response shape is represented by `CalculateMatchResponse` and `MajorMatchRankItem` in `backend-hpc/schemas.py` and `client/src/types/api.ts`.

At result level, the contract includes:

- `selected_career_tags`: the submitted unique tags;
- `recommendation_source` and `recommendation_model`;
- `top_matches`: one AI-generated item per selected tag;
- `academic_evidence_available` and an analysis-basis disclosure.

Each recommendation item includes:

- `career_tag_id`, `career_tag_label`, `major_id`, `major_name`;
- `match_percentage`, `rank`, `description`, and `recommendation_source`;
- optional `recommendation_scope_note` from backend taxonomy configuration when the tag-to-major mapping is broad;
- `benchmark_source`, `required_skills`, and nullable `profile_unmatched_skills`;
- `radar_data`: axis name, nullable user score, benchmark score, and score source.

`profile_unmatched_skills = null` means there was no academic evidence to compare. An empty array means evidence was available and no configured required skill was classified as unmatched. A populated array lists skills not found in that supplied profile.

## 5. Acceptance criteria

| ID | Given | When | Then |
|---|---|---|---|
| AC-SPEC-01 | `N` unique tags are selected | Live analysis succeeds | Exactly `N` unique recommendations return, with one matching selected tag per item and no unselected tag |
| AC-SPEC-02 | Qwen returns invalid output or is unavailable | Analysis is requested | The live path shows an actionable error/retry state; it does not show mock success data |
| AC-SPEC-03 | A valid AI result is displayed | The learner reviews the cards | Cards show the compact information in FR-03; explanation stays in the selected-major detail area |
| AC-SPEC-04 | Two or more recommendations have different details | The learner switches selected cards | Every detail field and chart follows the selected major; no details leak across selections |
| AC-SPEC-05 | A recommendation has valid per-major benchmarks | Its detail is opened | The chart and table show the same six configured axes and disclose the benchmark source |
| AC-SPEC-06 | No academic evidence exists | Its detail is opened | Benchmarks remain visible; learner values are unknown, gaps are `—`, and no zero is inferred |
| AC-SPEC-07 | Academic evidence exists but configured skills for an axis are not found | Its detail is opened | The axis uses the requested zero/source marker and an adjacent disclosure says it was not found in the supplied profile, without claiming lack of ability |
| AC-SPEC-08 | A saved response lacks the current metadata or does not match the selected tags | Results are loaded | It is marked stale and analysis is requested again; old data is not labeled current |
| AC-SPEC-09 | Demo mode is explicitly selected | Synthetic recommendations are displayed | Demo labeling is visible and the result is not represented as live AI output |
| AC-SPEC-10 | Keyboard or screen-reader navigation is used | The learner selects a recommendation and reads its radar | The selection state is announced; the data table exposes the same values without depending on chart hover |
| AC-SPEC-11 | A recommendation is shown for a selected field | Its explanation is rendered | It is Vietnamese, names the exact selected field and returned major, cites no unsubmitted skill, and discloses a broad tag-to-major mapping using the backend scope note |
| AC-SPEC-12 | Three unique fields are selected | Qwen generates recommendations | The backend requests one item per field, validates each, and aggregates exactly three; a failed item is retried once, then fails with its field named and no partial/mock result |
| AC-SPEC-13 | Two selected fields map to the same `major_id` | Results and roadmap choices are displayed | Both fields remain visible as separate selectable items with unique UI identity; the shared reference program/benchmark/roadmap is labeled clearly and no unsupported field-specific benchmark is invented |
| AC-SPEC-14 | A career recommendation is generated | Qwen analyzes the selected field | The request uses only international career-interest/skills references and submitted learner evidence; VKU curriculum records are excluded from career taxonomy and benchmark prompts |
| AC-SPEC-15 | A roadmap or academic chat request includes a cohort | Qwen responds | Retrieval is filtered to that VKU cohort, factual course claims cite retrieved official sources, and a missing cohort/source returns an explicit error without cross-cohort or mock data |

These criteria define expected behavior. They are not evidence that the criteria have passed. Tests and browser accessibility checks remain pending until run and recorded.

## 6. Implementation map and status

| Area | Current implementation location | Spec status |
|---|---|---|
| Qwen recommendation generation and candidate validation | `backend-hpc/recommendation_service.py` | VKU context excluded; international reference data/crosswalk still pending |
| Response DTO and nullable radar semantics | `backend-hpc/schemas.py` | Present in workspace; verification pending |
| Profile/course evidence vector and radar-axis skills | `backend-hpc/ml_engine.py` | Existing course/axis configuration remains legacy; sourced international crosswalk pending |
| Cohort-scoped VKU RAG for roadmap/chat | `backend-hpc/rag_service.py`, `backend-hpc/data_sources/vku-curricula/` | Fail-closed retrieval and response validation added; data import and runtime verification pending |
| API/result TypeScript contract and stale snapshot guard | `client/src/types/api.ts`, `client/src/modules/analytics/utils/recommendationSnapshot.ts`, `client/src/services/api.ts` | Present in workspace; verification pending |
| Compact cards, selected-major detail, radar and numeric table | `client/src/components/analysis/MajorCard.tsx`, `client/src/components/analysis/RadarComparison.tsx`, `client/src/app/result/page.tsx` | Present in workspace; visual QA pending |
| Roadmap selection identity for multiple fields sharing a program | `client/src/app/roadmap/page.tsx` | Implemented in workspace; visual QA pending |
| Automated/browser verification | Analytics tests and local browser | Not run for this spec |

Status labels reflect source inspection only. They must not be changed to “verified” without recorded test/browser evidence.

## 7. Open decisions and boundaries

1. **D02 — Result count, ranking, and AI score meaning:** this spec follows the user's request for exactly one result per selected tag (current endpoint limit: five), while the existing PRD says to show at most three recommendations. Reconcile that count rule, then decide who owns ranking, tie behavior, score precision, and the explanation of the match score. The estimate must not be called probability or calibrated confidence until decided and validated.
2. **D03 — Radar taxonomy and benchmark authority:** confirm the six axis IDs/names, range, source/version of per-major benchmark values, and the approved treatment of missing evidence. Specifically reconcile the requested zero-for-not-found display with the PRD rule that missing evidence is not zero.
3. **D04 — Skill evidence rules:** confirm which sources count, how skills are matched, and how course/project evidence or thresholds affect the skill list.
4. **D01 — No automatic mock fallback:** the current user request requires AI recommendations and a truthful error if AI is unavailable. Keep this behavior aligned with the PRD decision record.
5. **D05 — International career references:** source release, RIASEC profile method, reviewed occupation-to-major crosswalk, skill-to-axis mapping, and the treatment of U.S./EU source scope remain to be imported and reviewed. Until then, do not label internal configuration as internationally validated. VKU catalog evidence is reserved for cohort-specific roadmap/chat only.

This spec does not define new model prompts, change match-score calculations, approve a benchmark dataset, add new career tags, or define roadmap/simulation behavior. Such changes require an explicit spec revision first.

## 8. Change workflow from this point

For work in this feature:

1. Update this spec when the requested behavior or data contract changes.
2. Record affected acceptance-criterion IDs and any decision that remains open.
3. Make the smallest implementation change that satisfies the criteria.
4. Verify only the agreed criteria, and record exact commands/scenarios and outcomes. Mark unrun items `NOT VERIFIED`.
5. Update this spec and the Analytics PRD together when an owner decision resolves D01–D04.
