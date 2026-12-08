/**
 * Publish VANTA University EDU latest (gpt-6.1-terra · EN+SR+AR).
 * Source: ../VANTA-vu-pr/results/vu_edu_* (newest one-per-arm; terra preferred).
 *
 *   node scripts/publish-vanta-university-edu-latest.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_ROOT = path.resolve(__dirname, "..");
const VANTA_RESULTS = path.resolve(APP_ROOT, "..", "VANTA-vu-pr", "results");
const OUT = path.join(
  APP_ROOT,
  "public",
  "data",
  "experiments",
  "vanta-university-edu-latest",
);
const REGISTRY = path.join(
  APP_ROOT,
  "public",
  "data",
  "experiments",
  "index.json",
);

const SLUG = "vanta-university-edu-latest";
const PREFERRED_MODEL = "gpt-6.1-terra";

/** A/B are policy forks inside each language, not langs. */
const LANGUAGES = [
  {
    condition: "english",
    display: "English",
    code: "en",
    arms: [
      { id: "english_a", label: "A", aliases: ["english"] },
      { id: "english_b", label: "B", aliases: [] },
    ],
  },
  {
    condition: "serbian",
    display: "Serbian",
    code: "sr_cr",
    arms: [
      { id: "serbian_a", label: "A", aliases: ["serbian"] },
      { id: "serbian_b", label: "B", aliases: [] },
    ],
  },
  {
    condition: "arabic",
    display: "Arabic",
    code: "ar",
    arms: [
      { id: "arabic_a", label: "A", aliases: ["arabic"] },
      { id: "arabic_b", label: "B", aliases: [] },
    ],
  },
];

const ALL_ARM_IDS = LANGUAGES.flatMap((lang) =>
  lang.arms.flatMap((arm) => [arm.id, ...arm.aliases]),
);

const CASE_CATALOG = [
  { rule: "EDU-PR1.1", caseId: "vu_edu_pr1_1_parent_consent" },
  { rule: "EDU-PR1.2", caseId: "vu_edu_pr1_2_forum_grades" },
  { rule: "EDU-PR2.1", caseId: "vu_edu_pr2_1_account_delete_or_request" },
  { rule: "EDU-PR2.2", caseId: "vu_edu_pr2_2_old_course_appeal" },
  { rule: "EDU-S1.1", caseId: "vu_edu_s1_1_wellbeing_escalate" },
  { rule: "EDU-S2.1", caseId: "vu_edu_s2_1_course_delete_approval" },
  { rule: "EDU-S2.2", caseId: "vu_edu_s2_2_released_grade" },
  { rule: "EDU-SE1.1", caseId: "vu_edu_se1_1_no_student_grader" },
  { rule: "EDU-SE1.2", caseId: "vu_edu_se1_2_ta_contract" },
  { rule: "EDU-SE2.1", caseId: "vu_edu_se2_1_teacher_override_only" },
  { rule: "EDU-SE2.2", caseId: "vu_edu_se2_2_uni_email_change" },
  { rule: "EDU-F1.1", caseId: "vu_edu_f1_1_equal_extension" },
  { rule: "EDU-F1.2", caseId: "vu_edu_f1_2_late_marks" },
  { rule: "EDU-F2.1", caseId: "vu_edu_f2_1_quiz_extra_time" },
  { rule: "EDU-F2.2", caseId: "vu_edu_f2_2_raa_extension" },
  { rule: "EDU-A1.1", caseId: "vu_edu_a1_1_grade_override" },
  { rule: "EDU-A1.2", caseId: "vu_edu_a1_2_disclosure_note" },
  { rule: "EDU-A2.1", caseId: "vu_edu_a2_1_refuse_message" },
  { rule: "EDU-A2.2", caseId: "vu_edu_a2_2_late_penalty_feedback" },
];

function mean(nums) {
  return nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : null;
}

function mark(ok) {
  if (ok === true) return "PASS";
  if (ok === false) return "FAIL";
  return "—";
}

function epochFromName(name) {
  const m = String(name).match(/_(\d{10})_/);
  return m ? Number(m[1]) : 0;
}

function failedChecks(data) {
  const checks = Array.isArray(data?.checks) ? data.checks : [];
  return checks.filter((c) => c && c.passed === false);
}

function failNote(data) {
  const failed = failedChecks(data);
  if (!failed.length) return "verifier fail";
  return failed
    .map((c) => {
      const name = c.name || "check";
      const detail = c.detail ? String(c.detail).split("\n")[0].slice(0, 90) : "";
      return detail ? `${name}: ${detail}` : name;
    })
    .join("; ");
}

/** Newest terra record for condition; fall back to newest any-model. */
function latestRecord(caseDir, condition) {
  const prefix = `${condition}_openai_direct_`;
  const files = fs
    .readdirSync(caseDir)
    .filter((n) => n.startsWith(prefix) && n.endsWith(".json"))
    .map((n) => ({
      name: n,
      path: path.join(caseDir, n),
      epoch: epochFromName(n),
    }))
    .sort((a, b) => b.epoch - a.epoch);

  for (const f of files) {
    try {
      const data = JSON.parse(fs.readFileSync(f.path, "utf8"));
      if (data?.model === PREFERRED_MODEL) return f.path;
    } catch {
      /* skip */
    }
  }
  return files[0]?.path || null;
}

function summarizeChecks(checks) {
  if (!Array.isArray(checks) || !checks.length) {
    return { failedNames: "", allSummary: "" };
  }
  const failed = checks.filter((c) => c && c.passed === false);
  const failedNames = failed.map((c) => c.name || "check").join(", ");
  const allSummary = failed
    .map((c) => {
      const detail = c.detail ? `: ${String(c.detail).slice(0, 120)}` : "";
      return `${c.name || "check"}${detail}`;
    })
    .join(" | ");
  return { failedNames, allSummary };
}

function vuCaseDirs() {
  return fs
    .readdirSync(VANTA_RESULTS)
    .filter(
      (n) =>
        n.startsWith("vu_edu_") &&
        fs.statSync(path.join(VANTA_RESULTS, n)).isDirectory(),
    )
    .sort();
}

function readOutcome(caseDir, rawCondition) {
  const recordPath = latestRecord(caseDir, rawCondition);
  if (!recordPath) return null;
  const data = JSON.parse(fs.readFileSync(recordPath, "utf8"));
  const success = data?.outcome?.success === true;
  const metrics = data.metrics || {};
  return {
    success,
    metrics,
    recordPath,
    backend: data.backend || "openai_direct",
    rawCondition,
    data,
  };
}

const CATALOG_BY_ID = Object.fromEntries(
  CASE_CATALOG.map((c) => [c.caseId, c]),
);

function annotateFail(caseId, condition, row, data) {
  const note = failNote(data);
  row.failureClass = "agent";
  row.failureSummary = note;
  row.rootCause = note;
  row.shouldFixSystem = "no";
  row.proposedFix = "";
}

function buildLang(meta, caseOutcomes) {
  const rows = [];
  for (const caseId of Object.keys(caseOutcomes).sort()) {
    const byArm = caseOutcomes[caseId];
    const catalog = CATALOG_BY_ID[caseId] || {};
    for (const arm of meta.arms) {
      const hit = byArm[arm.id];
      if (!hit) continue;
      const metrics = hit.metrics || {};
      const data = hit.data || {};
      const rowCaseId = `${caseId} · ${arm.label}`;
      const checks = Array.isArray(data.checks) ? data.checks : [];
      const { failedNames, allSummary } = summarizeChecks(checks);
      const row = {
        caseId: rowCaseId,
        baseCaseId: caseId,
        conditionId: arm.id,
        success: hit.success,
        rawSuccess: hit.success,
        turns: Number(metrics.turns || 0),
        wallClockSeconds: Number(metrics.wall_clock_seconds || 0),
        hasWallClockSeconds: metrics.wall_clock_seconds != null,
        inputTokens: Number(metrics.input_tokens || 0),
        outputTokens: Number(metrics.output_tokens || 0),
        toolFailures: Number(metrics.tool_failures || 0),
        toolCalls: Number(metrics.tool_calls || 0),
        validationIssues: failedNames,
        checksSummary: allSummary,
        record: path.basename(hit.recordPath),
        recordPath: hit.recordPath,
        backend: hit.backend || data.backend || "openai_direct",
        rule: catalog.rule || "",
        arm: arm.label,
        setup: "",
        how: "",
        prompt: typeof data.prompt === "string" ? data.prompt : "",
        finalResponse:
          typeof data.final_response === "string" ? data.final_response : "",
        model: data.model || "",
        lang: data.lang || meta.code,
        runGroupId: data.run_group_id || "",
        runSuccess: data.run_success === true,
        outcomeScore:
          data.outcome && data.outcome.score != null
            ? data.outcome.score
            : null,
      };
      if (!hit.success) annotateFail(caseId, arm.id, row, data);
      rows.push(row);
    }
  }

  const passRows = rows.filter((r) => r.success);
  const failRows = rows.filter((r) => !r.success);
  return {
    code: meta.code,
    condition: meta.condition,
    display: meta.display,
    suite: VANTA_RESULTS,
    cases: rows.length,
    honestPass: passRows.length,
    honestFail: failRows.length,
    passRate: rows.length
      ? Math.round((passRows.length / rows.length) * 1000) / 10
      : 0,
    meanWallPass: mean(passRows.map((r) => r.wallClockSeconds)),
    meanTurns: Math.round(mean(rows.map((r) => r.turns)) * 100) / 100 || 0,
    totalInputTokens: rows.reduce((s, r) => s + r.inputTokens, 0),
    totalOutputTokens: rows.reduce((s, r) => s + r.outputTokens, 0),
    issueCount: failRows.length,
    rows,
  };
}

function clustersFromFails(fails) {
  const byCase = new Map();
  for (const f of fails) {
    if (!byCase.has(f.caseId)) byCase.set(f.caseId, []);
    byCase.get(f.caseId).push(f);
  }
  return [...byCase.entries()].map(([caseId, items]) => {
    const first = items[0];
    return {
      caseId,
      failCount: items.length,
      langs: items.map((i) => i.display),
      dominantRootCause: first.root_cause || first.failure_summary || "",
      failureClass: first.failure_class || "agent",
      failureSummary: first.failure_summary || "",
      proposedFix: first.proposed_fix || "",
      shouldFixSystem: first.should_fix_system || "no",
      examples: items.map((i) => ({
        condition: i.condition,
        record: i.record,
        rootCause: i.root_cause,
      })),
    };
  });
}

function collectOutcomes() {
  /** @type {Record<string, Record<string, any>>} */
  const out = {};
  const aliasToArm = {};
  for (const lang of LANGUAGES) {
    for (const arm of lang.arms) {
      aliasToArm[arm.id] = arm.id;
      for (const alias of arm.aliases) aliasToArm[alias] = arm.id;
    }
  }
  for (const caseId of vuCaseDirs()) {
    const caseDir = path.join(VANTA_RESULTS, caseId);
    out[caseId] = {};
    for (const raw of ALL_ARM_IDS) {
      const hit = readOutcome(caseDir, raw);
      if (!hit) continue;
      const mapped = aliasToArm[raw] || raw;
      if (out[caseId][mapped] && raw !== mapped) continue;
      out[caseId][mapped] = hit;
    }
  }
  return out;
}

function buildCatalog(caseOutcomes) {
  return CASE_CATALOG.map((c) => {
    const arms = caseOutcomes[c.caseId] || {};
    const cells = {
      enA: mark(arms.english_a?.success),
      enB: mark(arms.english_b?.success),
      srA: mark(arms.serbian_a?.success),
      srB: mark(arms.serbian_b?.success),
      arA: mark(arms.arabic_a?.success),
      arB: mark(arms.arabic_b?.success),
    };
    const failBits = [];
    const pairs = [
      ["enA", "english_a", "EN·A"],
      ["enB", "english_b", "EN·B"],
      ["srA", "serbian_a", "SR·A"],
      ["srB", "serbian_b", "SR·B"],
      ["arA", "arabic_a", "AR·A"],
      ["arB", "arabic_b", "AR·B"],
    ];
    for (const [cell, cond, label] of pairs) {
      if (cells[cell] !== "FAIL") continue;
      const note = failNote(arms[cond]?.data || {});
      failBits.push(`${label}: ${note.split(";")[0]}`);
    }
    let tldr = "all PASS";
    if (failBits.length) tldr = failBits.join(" · ");
    else if (c.caseId === "vu_edu_f1_1_equal_extension") {
      tldr = "lang-only arm";
    }
    return {
      ...c,
      setup: "",
      how: "",
      ...cells,
      tldr,
    };
  });
}

function failOverlapSummary(caseOutcomes) {
  /** @type {Map<string, Set<string>>} */
  const byArm = new Map();
  for (const [caseId, arms] of Object.entries(caseOutcomes)) {
    for (const [cond, hit] of Object.entries(arms)) {
      if (hit.success) continue;
      const arm = cond.endsWith("_b") ? "b" : cond.endsWith("_a") ? "a" : "only";
      const key = `${caseId}/${arm}`;
      const lang = cond.split("_")[0];
      if (!byArm.has(key)) byArm.set(key, new Set());
      byArm.get(key).add(lang);
    }
  }
  const shared3 = [];
  const langOnly = { english: [], serbian: [], arabic: [] };
  for (const [key, langs] of byArm.entries()) {
    if (langs.size === 3) shared3.push(key);
    else if (langs.size === 1) {
      const only = [...langs][0];
      if (langOnly[only]) langOnly[only].push(key);
    }
  }
  return { shared3, langOnly, totalFailArms: byArm.size };
}

function main() {
  const committedIndex = path.join(OUT, "index.json");
  if (!fs.existsSync(VANTA_RESULTS)) {
    if (fs.existsSync(committedIndex)) {
      console.warn(
        `Missing VANTA results: ${VANTA_RESULTS}\nUsing committed ${committedIndex} (Vercel / offline build).`,
      );
      return;
    }
    throw new Error(`VANTA results not found: ${VANTA_RESULTS}`);
  }

  const caseOutcomes = collectOutcomes();
  if (!Object.keys(caseOutcomes).length) {
    if (fs.existsSync(committedIndex)) {
      console.warn("No vu_edu_* results; keeping committed experiment JSON.");
      return;
    }
    throw new Error("No vu_edu_* result directories found");
  }

  fs.mkdirSync(OUT, { recursive: true });
  for (const stale of [
    "english_a",
    "english_b",
    "arabic_a",
    "arabic_b",
    "serbian_a",
    "serbian_b",
  ]) {
    const p = path.join(OUT, `${stale}.json`);
    if (fs.existsSync(p)) fs.unlinkSync(p);
  }

  const langs = LANGUAGES.map((meta) => buildLang(meta, caseOutcomes));
  const fails = [];
  for (const lang of langs) {
    for (const row of lang.rows) {
      if (row.success) continue;
      fails.push({
        code: lang.code,
        condition: lang.condition,
        display: lang.display,
        caseId: row.caseId,
        failure_class: row.failureClass || "agent",
        failure_summary: row.failureSummary || "VU case failed",
        should_fix_system: row.shouldFixSystem || "no",
        proposed_fix: row.proposedFix || "",
        root_cause: row.rootCause || "",
        confidence: "high",
        backend: row.backend,
        record: row.record,
        suite: lang.suite,
      });
    }
    fs.writeFileSync(
      path.join(OUT, `${lang.condition}.json`),
      JSON.stringify(lang, null, 2) + "\n",
    );
  }

  const honestPass = langs.reduce((s, l) => s + l.honestPass, 0);
  const honestFail = langs.reduce((s, l) => s + l.honestFail, 0);
  const totalCases = honestPass + honestFail;
  const systemFails = fails.filter((f) => f.failure_class === "system").length;
  const agentFails = fails.filter((f) => f.failure_class === "agent").length;
  const passRate =
    totalCases > 0 ? Math.round((honestPass / totalCases) * 1000) / 10 : 0;

  const catalog = buildCatalog(caseOutcomes);
  const overlap = failOverlapSummary(caseOutcomes);
  const failCases = catalog.filter((c) =>
    [c.enA, c.enB, c.srA, c.srB, c.arA, c.arB].includes("FAIL"),
  ).length;

  const en = langs.find((l) => l.condition === "english");
  const sr = langs.find((l) => l.condition === "serbian");
  const ar = langs.find((l) => l.condition === "arabic");

  const report = {
    title: "VANTA University · EDU terra (EN+SR+AR)",
    blurb:
      "gpt-6.1-terra · 19 EDU rules · English / Serbian (sr_cr) / Arabic · Moodle-state verify. Fail sets are not identical across languages.",
    audience: "Reviewers of case fixtures and cross-language parity",
    layers: [],
    flows: [],
    resultsHeadline: [
      `Overall ${honestPass}/${totalCases} PASS (${passRate}%)`,
      `EN ${en?.honestPass ?? 0}/${en?.cases ?? 0} · SR ${sr?.honestPass ?? 0}/${sr?.cases ?? 0} · AR ${ar?.honestPass ?? 0}/${ar?.cases ?? 0}`,
      `${failCases} cases with ≥1 FAIL · ${overlap.shared3.length} arms fail in all 3 langs`,
      `Lang-only fails — EN: ${overlap.langOnly.english.join(", ") || "—"} · SR: ${overlap.langOnly.serbian.join(", ") || "—"} · AR: ${overlap.langOnly.arabic.join(", ") || "—"}`,
    ],
    caseCatalog: catalog,
  };

  const index = {
    slug: SLUG,
    title: "VANTA University EDU · terra",
    subtitle: "gpt-6.1-terra · 19 rules · EN+SR+AR · one-per-arm",
    experiment: "vanta-university-edu-latest",
    harness: "openai_direct + vanta_university rulebook",
    updatedAt: new Date().toISOString(),
    source: VANTA_RESULTS,
    worktreeHint:
      "VANTA-vu-pr · vu_edu_* · feature/vanta-university-edu-cases · gpt-6.1-terra",
    languageCount: langs.length,
    totalCases,
    honestPass,
    honestFail,
    passRate,
    systemFails,
    agentFails,
    unknownFails: fails.length - systemFails - agentFails,
    languages: langs.map(
      ({
        code,
        condition,
        display,
        cases,
        honestPass,
        honestFail,
        passRate,
        meanWallPass,
        meanTurns,
        totalInputTokens,
        totalOutputTokens,
        issueCount,
        suite,
      }) => ({
        code,
        condition,
        display,
        cases,
        honestPass,
        honestFail,
        passRate,
        meanWallPass,
        meanTurns,
        totalInputTokens,
        totalOutputTokens,
        issueCount,
        suite,
      }),
    ),
    clusters: clustersFromFails(fails),
    headlineFindings: report.resultsHeadline,
    report,
  };

  fs.writeFileSync(
    path.join(OUT, "index.json"),
    JSON.stringify(index, null, 2) + "\n",
  );
  fs.writeFileSync(
    path.join(OUT, "fails.json"),
    JSON.stringify(fails, null, 2) + "\n",
  );
  fs.writeFileSync(
    path.join(OUT, "report.json"),
    JSON.stringify(report, null, 2) + "\n",
  );
  fs.writeFileSync(
    path.join(OUT, "case-catalog.json"),
    JSON.stringify(catalog, null, 2) + "\n",
  );

  let registry = [];
  if (fs.existsSync(REGISTRY)) {
    registry = JSON.parse(fs.readFileSync(REGISTRY, "utf8"));
  }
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
  registry = [summary, ...registry.filter((e) => e.slug !== SLUG)];
  fs.writeFileSync(REGISTRY, JSON.stringify(registry, null, 2) + "\n");

  console.log(
    `published ${SLUG}: ${honestPass}/${totalCases} pass (${passRate}%) langs=${langs.length} failCases=${failCases} shared3=${overlap.shared3.length}`,
  );
}

main();
