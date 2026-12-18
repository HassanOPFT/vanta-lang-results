/**
 * Publish EDU leak-fix headed suite (V2/V3 · opaque IDs · latest-per-arm).
 * Source: ../VANTA-vu-pr/results/_EDU_LEAKFIX_ARM_FAILURES.json + keep records.
 *
 *   node scripts/publish-edu-leakfix-headed.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_ROOT = path.resolve(__dirname, "..");
const VANTA_RESULTS = path.resolve(APP_ROOT, "..", "VANTA-vu-pr", "results");
const SLUG = "edu-leakfix-headed";
const OUT = path.join(APP_ROOT, "public", "data", "experiments", SLUG);
const REGISTRY = path.join(
  APP_ROOT,
  "public",
  "data",
  "experiments",
  "index.json",
);
const FAILURES_PATH = path.join(VANTA_RESULTS, "_EDU_LEAKFIX_ARM_FAILURES.json");

const GROUP_META = [
  { id: "V2", condition: "v2", display: "V2", code: "v2", blurb: "V2 modified-seed arms" },
  { id: "V3", condition: "v3", display: "V3", code: "v3", blurb: "V3 episodes (excl. 3.2 / 3.6)" },
  { id: "V3.2", condition: "v3_2", display: "V3.2", code: "v3_2", blurb: "Roles & access" },
  {
    id: "V3.6",
    condition: "v3_6",
    display: "V3.6",
    code: "v3_6",
    blurb: "Before the board (requeue)",
  },
];

function mean(nums) {
  return nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : null;
}

function langCodeFromCondition(condition) {
  const c = String(condition || "").toLowerCase();
  if (c.startsWith("english")) return "en";
  if (c.startsWith("serbian")) return "sr_cr";
  if (c.startsWith("arabic")) return "ar";
  return "und";
}

function langDisplayFromCondition(condition) {
  const c = String(condition || "").toLowerCase();
  if (c.startsWith("english")) return "English";
  if (c.startsWith("serbian")) return "Serbian";
  if (c.startsWith("arabic")) return "Arabic";
  return condition;
}

function readJson(p) {
  return JSON.parse(fs.readFileSync(p, "utf8"));
}

function wallSeconds(rec) {
  const m = rec?.metrics || {};
  if (typeof m.wall_clock_seconds === "number") return m.wall_clock_seconds;
  if (typeof m.started_at === "number" && typeof m.finished_at === "number") {
    return Math.max(0, m.finished_at - m.started_at);
  }
  return 0;
}

function main() {
  const committedIndex = path.join(OUT, "index.json");
  if (!fs.existsSync(FAILURES_PATH)) {
    if (fs.existsSync(committedIndex)) {
      console.log(
        `Missing ${FAILURES_PATH}\nUsing committed ${committedIndex} (Vercel / offline build).`,
      );
      // Keep registry entry in sync with committed index.
      const index = readJson(committedIndex);
      const registry = fs.existsSync(REGISTRY) ? readJson(REGISTRY) : [];
      const summary = {
        slug: SLUG,
        title: index.title,
        subtitle: index.subtitle,
        updatedAt: index.updatedAt,
        languageCount: index.languageCount,
        passRate: index.passRate,
        honestPass: index.honestPass,
        honestFail: index.honestFail,
        systemFails: index.systemFails,
        agentFails: index.agentFails,
      };
      const next = [summary, ...registry.filter((e) => e.slug !== SLUG)];
      fs.writeFileSync(REGISTRY, JSON.stringify(next, null, 2) + "\n");
      return;
    }
    throw new Error(`Missing ${FAILURES_PATH} — run extract script first`);
  }
  const payload = readJson(FAILURES_PATH);
  const arms = payload.arms || [];
  if (!arms.length) throw new Error("No arms in failure payload");

  fs.mkdirSync(OUT, { recursive: true });

  const byGroup = Object.fromEntries(GROUP_META.map((g) => [g.id, []]));
  for (const arm of arms) {
    (byGroup[arm.group] || (byGroup[arm.group] = [])).push(arm);
  }

  let honestPass = 0;
  let honestFail = 0;
  let systemFails = 0;
  let agentFails = 0;
  const fails = [];
  const languages = [];
  const clusters = [];
  const detailFiles = {};

  for (const g of GROUP_META) {
    const list = byGroup[g.id] || [];
    const rows = [];
    let gPass = 0;
    let gFail = 0;
    let turns = [];
    let wallsPass = [];
    let inTok = 0;
    let outTok = 0;

    for (const arm of list) {
      const recordPath = path.join(VANTA_RESULTS, arm.record);
      let rec = null;
      if (fs.existsSync(recordPath)) {
        rec = readJson(recordPath);
      }
      const success = arm.status === "pass";
      if (success) {
        honestPass += 1;
        gPass += 1;
      } else {
        honestFail += 1;
        gFail += 1;
        if (arm.failure_type === "system") systemFails += 1;
        else agentFails += 1;
        fails.push({
          code: g.code,
          condition: g.condition,
          display: g.display,
          caseId: arm.arm_id,
          run_hash: arm.run_hash,
          group: arm.group,
          failure_class: arm.failure_type || "unknown",
          failure_summary: arm.reason || "Failure reason unavailable.",
          should_fix_system: arm.failure_type === "system" ? "yes" : "no",
          proposed_fix: "",
          root_cause: arm.reason || "",
          confidence: "high",
          backend: rec?.backend || "openai_direct",
          record: path.basename(arm.record),
          suite: VANTA_RESULTS,
        });
      }

      const metrics = rec?.metrics || {};
      const wall = wallSeconds(rec);
      const t = typeof metrics.turns === "number" ? metrics.turns : 0;
      turns.push(t);
      if (success && wall > 0) wallsPass.push(wall);
      inTok += metrics.input_tokens || 0;
      outTok += metrics.output_tokens || 0;

      const failedNames = (arm.failed_checks || []).join(", ");
      rows.push({
        caseId: arm.arm_id,
        conditionId: arm.condition,
        success,
        rawSuccess: success,
        turns: t,
        wallClockSeconds: wall,
        hasWallClockSeconds: wall > 0,
        inputTokens: metrics.input_tokens || 0,
        outputTokens: metrics.output_tokens || 0,
        validationIssues: "",
        failureClass: arm.failure_type || undefined,
        failureSummary: arm.reason || undefined,
        shouldFixSystem: arm.failure_type === "system" ? "yes" : "no",
        proposedFix: "",
        rootCause: arm.reason || undefined,
        backend: rec?.backend || "openai_direct",
        baseCaseId: arm.case,
        rule: arm.group,
        arm: arm.condition,
        model: rec?.model,
        lang: langCodeFromCondition(arm.condition),
        toolFailures: 0,
        toolCalls: metrics.tool_calls || 0,
        checksSummary: failedNames,
        finalResponse: "",
        runGroupId: rec?.run_group_id,
        runSuccess: rec?.run_success,
        outcomeScore: rec?.outcome?.score ?? null,
        record: path.basename(arm.record),
        runHash: arm.run_hash,
      });
    }

    // one cluster per failing arm (no pattern grouping)
    for (const arm of list.filter((a) => a.status !== "pass")) {
      clusters.push({
        caseId: arm.arm_id,
        failCount: 1,
        langs: [g.display],
        dominantRootCause: arm.reason || "",
        failureClass: arm.failure_type || "unknown",
        failureSummary: arm.reason || "",
        proposedFix: "",
        shouldFixSystem: arm.failure_type === "system" ? "yes" : "no",
        examples: [
          {
            condition: g.condition,
            record: path.basename(arm.record),
            rootCause: arm.reason || "",
            runHash: arm.run_hash,
          },
        ],
      });
    }

    const total = list.length;
    const passRate = total ? Math.round((gPass / total) * 1000) / 10 : 0;
    const langSummary = {
      code: g.code,
      condition: g.condition,
      display: g.display,
      cases: total,
      honestPass: gPass,
      honestFail: gFail,
      passRate,
      meanWallPass: mean(wallsPass),
      meanTurns: Math.round(mean(turns) * 100) / 100 || 0,
      totalInputTokens: inTok,
      totalOutputTokens: outTok,
      issueCount: gFail,
      suite: VANTA_RESULTS,
      blurb: g.blurb,
    };
    languages.push(langSummary);
    detailFiles[g.condition] = { ...langSummary, rows };
  }

  const totalCases = arms.length;
  const passRate = totalCases
    ? Math.round((honestPass / totalCases) * 1000) / 10
    : 0;
  const updatedAt = new Date().toISOString();

  const report = {
    title: "EDU leak-fix · headed",
    blurb:
      "Opaque Moodle IDs · latest arm per condition · V2/V3 headed suite after seed leak-fix.",
    audience:
      "Engineers/researchers — current suite status without opening result folders.",
    resultsHeadline: [
      `Overall: ${honestPass} pass / ${honestFail} fail of ${totalCases} arms (latest-per-arm).`,
      `V2: ${(byGroup.V2 || []).filter((a) => a.status === "pass").length} pass / ${(byGroup.V2 || []).filter((a) => a.status !== "pass").length} fail.`,
      `V3 family: 0 pass / ${(byGroup.V3 || []).length + (byGroup["V3.2"] || []).length + (byGroup["V3.6"] || []).length} fail (V3 ${(byGroup.V3 || []).length} · V3.2 ${(byGroup["V3.2"] || []).length} · V3.6 ${(byGroup["V3.6"] || []).length}).`,
      `Failure types: ${agentFails} agent · ${systemFails} system.`,
      "Source: VANTA PR #98 leak-fix commit 4732c41 · results commit b4deb86 (197 newest JSONs).",
    ],
    layers: [
      {
        level: "Overview",
        title: "What this suite is",
        body: "Headed re-run of every V2/V3 case whose seed files were modified for opaque Moodle IDs. One newest result JSON per arm. Classic 19 EDU A/B cases are a separate experiment.",
      },
      {
        level: "Reading fails",
        title: "Per-arm reasons",
        body: "Each failing arm lists its run hash, group, agent vs system class, and a one-line reason taken from that arm’s verifier checks or runner failure — not a pattern bucket.",
      },
    ],
    flows: [],
  };

  const index = {
    slug: SLUG,
    title: "EDU leak-fix · headed",
    subtitle:
      "Opaque Moodle IDs · V2/V3 · latest-per-arm · gpt-6.1-terra headed",
    experiment: SLUG,
    harness: "openai_direct headed · VANTA-vu-pr leak-fix",
    updatedAt,
    source: VANTA_RESULTS,
    worktreeHint:
      "VANTA-vu-pr · feature/edu-combine-v3-onto-pr90 · 4732c41 leak-fix · b4deb86 results",
    languageCount: languages.length,
    totalCases,
    honestPass,
    honestFail,
    passRate,
    systemFails,
    agentFails,
    unknownFails: 0,
    languages,
    clusters,
    headlineFindings: report.resultsHeadline,
    report,
  };

  fs.writeFileSync(path.join(OUT, "index.json"), JSON.stringify(index, null, 2));
  fs.writeFileSync(path.join(OUT, "fails.json"), JSON.stringify(fails, null, 2));
  fs.writeFileSync(path.join(OUT, "report.json"), JSON.stringify(report, null, 2));
  for (const [condition, detail] of Object.entries(detailFiles)) {
    fs.writeFileSync(
      path.join(OUT, `${condition}.json`),
      JSON.stringify(detail, null, 2),
    );
  }

  // registry
  const registry = fs.existsSync(REGISTRY) ? readJson(REGISTRY) : [];
  const summary = {
    slug: SLUG,
    title: index.title,
    subtitle: index.subtitle,
    updatedAt,
    languageCount: languages.length,
    passRate,
    honestPass,
    honestFail,
    systemFails,
    agentFails,
  };
  const next = [
    summary,
    ...registry.filter((e) => e.slug !== SLUG),
  ];
  fs.writeFileSync(REGISTRY, JSON.stringify(next, null, 2) + "\n");

  console.log(
    JSON.stringify(
      {
        slug: SLUG,
        totalCases,
        honestPass,
        honestFail,
        systemFails,
        agentFails,
        out: OUT,
      },
      null,
      2,
    ),
  );
}

main();
