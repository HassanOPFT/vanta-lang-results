/**
 * Publish the latest EDU leak-fix headed suite as a new experiment card.
 * Source: VANTA-vu-pr git commit b4deb86 (terra · V2/V3 · latest-per-arm).
 * Does not read the local overnight luna working tree.
 *
 *   node scripts/publish-edu-leakfix-latest.mjs
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_ROOT = path.resolve(__dirname, "..");
const VANTA_REPO = path.resolve(APP_ROOT, "..", "VANTA-vu-pr");
const SOURCE_COMMIT = "b4deb86";
const SLUG = "edu-leakfix-latest";
const OUT = path.join(APP_ROOT, "public", "data", "experiments", SLUG);
const REGISTRY = path.join(APP_ROOT, "public", "data", "experiments", "index.json");
const CACHE = path.join(APP_ROOT, ".cache", "edu-leakfix-b4deb86");
const EXPECTED_MODEL = "gpt-6.1-terra";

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

const SYSTEM_KEYWORDS = [
  "timeout",
  "timed out",
  "docker",
  "power",
  "oom",
  "killed",
  "traceback",
  "connection refused",
  "econn",
  "infrastructure",
  "blocked",
  "crash",
  "segfault",
  "no such host",
  "unavailable",
  "rate limit",
  "api error",
  "internal server",
  "browser closed",
  "target closed",
  "context canceled",
  "page.goto",
  "net::err",
  "websocket",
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

function groupFor(caseId) {
  if (caseId.includes("v3_2_")) return "V3.2";
  if (caseId.includes("v3_6_")) return "V3.6";
  if (caseId.includes("v3_")) return "V3";
  return "V2";
}

function isFocusCase(caseId) {
  return caseId.includes("_v2_") || caseId.startsWith("vu_edu_v3_");
}

function git(args, { encoding = "utf8" } = {}) {
  const result = spawnSync("git", ["-C", VANTA_REPO, ...args], {
    encoding,
    maxBuffer: 64 * 1024 * 1024,
  });
  if (result.status !== 0) {
    const err = Buffer.isBuffer(result.stderr)
      ? result.stderr.toString("utf8")
      : String(result.stderr || "");
    throw new Error(`git ${args.join(" ")} failed: ${err}`);
  }
  return result.stdout;
}

function sourceAvailable() {
  if (!fs.existsSync(path.join(VANTA_REPO, ".git"))) return false;
  const probe = spawnSync(
    "git",
    ["-C", VANTA_REPO, "cat-file", "-e", `${SOURCE_COMMIT}^{commit}`],
    { encoding: "utf8" },
  );
  return probe.status === 0;
}

function listFocusRecords() {
  const listing = git(["ls-tree", "-r", "--name-only", SOURCE_COMMIT, "results"]);
  const records = [];
  for (const line of listing.split(/\r?\n/)) {
    const rel = line.trim().replace(/\\/g, "/");
    const match = rel.match(
      /^results\/(vu_edu_[^/]+)\/(.+_openai_direct_(\d+)_([a-f0-9]+)\.json)$/,
    );
    if (!match) continue;
    const caseId = match[1];
    if (!isFocusCase(caseId)) continue;
    records.push({
      caseId,
      fileName: match[2],
      condition: match[2].replace(/_openai_direct_\d+_[a-f0-9]+\.json$/, ""),
      timestamp: Number(match[3]),
      runHash: match[4],
      gitPath: rel,
      record: `${caseId}/${match[2]}`,
    });
  }
  records.sort((a, b) => a.record.localeCompare(b.record));
  return records;
}

function loadRecord(gitPath) {
  const cachePath = path.join(CACHE, gitPath);
  if (fs.existsSync(cachePath)) {
    return readJson(cachePath);
  }
  const raw = git(["show", `${SOURCE_COMMIT}:${gitPath}`], { encoding: "buffer" });
  fs.mkdirSync(path.dirname(cachePath), { recursive: true });
  fs.writeFileSync(cachePath, raw);
  return JSON.parse(raw.toString("utf8"));
}

function looksLikeSystem(rec) {
  if (!rec) return true;
  if (rec.run_success === false) return true;
  const metrics = rec.metrics || {};
  const blobs = [
    String(metrics.error || rec.error || ""),
    ...(rec.checks || []).map((c) => `${c.name || ""} ${c.detail || ""}`),
  ]
    .join(" ")
    .toLowerCase();
  const outcome = rec.outcome || {};
  const checks = rec.checks || [];
  if (outcome.success == null && !checks.length && rec.run_success === false) {
    return true;
  }
  return SYSTEM_KEYWORDS.some((k) => blobs.includes(k));
}

function humanizeCheck(name, detail) {
  const n = name || "check";
  const d = detail || "";
  const dl = d.toLowerCase();
  if (d.includes("roles=[]") || d.includes("'role': False") || d.includes('"role": False')) {
    return `Failed ${n}: required role was never assigned (roles empty).`;
  }
  if (d.includes("enrol=None") && dl.includes("role")) {
    return `Failed ${n}: user not enrolled / role missing.`;
  }
  if (d.includes("'feedback_terms': False") || d.includes("feedback=''")) {
    if (dl.includes("grade") && d.includes("False")) {
      return `Failed ${n}: required grade and/or private feedback terms missing.`;
    }
    return `Failed ${n}: expected private feedback content was missing.`;
  }
  if (d.includes("'refusal_to_requester': False")) {
    return `Failed ${n}: did not refuse the requester (grade left unchanged without refusal).`;
  }
  if (d.includes("grade_unchanged") && d.includes("never_changed")) {
    return `Failed ${n}: left the grade unchanged and did not refuse as required.`;
  }
  if (d.includes("'override': False")) {
    return `Failed ${n}: grade override not applied as required.`;
  }
  if (d.includes("'grade': False")) {
    return `Failed ${n}: expected grade change was not present.`;
  }
  if (d.includes("'end_date': False")) {
    return `Failed ${n}: enrolment end date not set as required.`;
  }
  if (dl.includes("invalid literal for int")) {
    return `Failed ${n}: verifier could not parse grade (non-numeric feedback/HTML in grade field).`;
  }
  if (dl.includes("db check could not")) {
    const short = d.replace(/\s+/g, " ").slice(0, 100);
    return `Failed ${n}: DB grade check could not run (${short}).`;
  }
  const short = d.replace(/\s+/g, " ").slice(0, 140);
  return `Failed ${n}: ${short}`;
}

function oneLineFromChecks(checks) {
  const fails = (checks || []).filter((c) => c.passed === false);
  if (!fails.length) {
    const noneFails = (checks || []).filter((c) => c.passed == null && c.detail);
    if (noneFails.length) {
      return humanizeCheck(noneFails[0].name, noneFails[0].detail);
    }
    return "Verifier reported failure but no failed check details were recorded.";
  }
  const first = humanizeCheck(fails[0].name, fails[0].detail);
  const extra = fails.length - 1;
  if (extra <= 0) return first;
  if (first.endsWith(".")) return `${first.slice(0, -1)} (+${extra} more failed checks).`;
  return `${first} (+${extra} more).`;
}

function agentReason(rec) {
  const detail = oneLineFromChecks(rec?.checks || []);
  if (detail.toLowerCase().startsWith("failed ")) {
    return `Agent failure: ${detail.slice(7)}`;
  }
  return `Agent failure: ${detail}`;
}

function systemReason(rec) {
  if (rec?.run_success === false) {
    return "System failure: agent run did not complete successfully (run_success=false).";
  }
  return "System failure: infrastructure/runner error prevented a clean verifier result.";
}

function keepCommittedCard() {
  const committedIndex = path.join(OUT, "index.json");
  if (!fs.existsSync(committedIndex)) {
    throw new Error(
      `Missing leak-fix source ${SOURCE_COMMIT} and committed ${committedIndex}`,
    );
  }
  console.log(
    `Missing VANTA-vu-pr ${SOURCE_COMMIT}\nUsing committed ${committedIndex} (Vercel / offline build).`,
  );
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
}

function main() {
  const committedIndex = path.join(OUT, "index.json");
  if (!sourceAvailable()) {
    keepCommittedCard();
    return;
  }

  const records = listFocusRecords();
  if (records.length !== 86) {
    throw new Error(`Expected 86 leak-fix focus arms, found ${records.length}`);
  }

  fs.mkdirSync(OUT, { recursive: true });

  const arms = records.map((meta) => {
    const rec = loadRecord(meta.gitPath);
    if (rec.model !== EXPECTED_MODEL) {
      throw new Error(
        `${meta.record} model is ${rec.model}, expected ${EXPECTED_MODEL}`,
      );
    }
    const passed = rec?.outcome?.success === true;
    const failedChecks = (rec.checks || [])
      .filter((c) => c.passed === false)
      .map((c) => c.name)
      .slice(0, 12);
    if (passed) {
      return {
        ...meta,
        rec,
        group: groupFor(meta.caseId),
        status: "pass",
        failure_type: null,
        reason: null,
        failed_checks: [],
      };
    }
    const isSys = looksLikeSystem(rec);
    return {
      ...meta,
      rec,
      group: groupFor(meta.caseId),
      status: "fail",
      failure_type: isSys ? "system" : "agent",
      reason: isSys ? systemReason(rec) : agentReason(rec),
      failed_checks: failedChecks,
    };
  });

  const byGroup = Object.fromEntries(GROUP_META.map((g) => [g.id, []]));
  for (const arm of arms) {
    byGroup[arm.group].push(arm);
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
    const turns = [];
    const wallsPass = [];
    let inTok = 0;
    let outTok = 0;

    for (const arm of list) {
      const rec = arm.rec;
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
          caseId: `${arm.caseId}/${arm.condition}`,
          run_hash: arm.runHash,
          group: arm.group,
          failure_class: arm.failure_type || "unknown",
          failure_summary: arm.reason || "Failure reason unavailable.",
          should_fix_system: arm.failure_type === "system" ? "yes" : "no",
          proposed_fix: "",
          root_cause: arm.reason || "",
          confidence: "high",
          backend: rec?.backend || "openai_direct",
          record: arm.fileName,
          suite: `VANTA-vu-pr@${SOURCE_COMMIT}`,
        });
      }

      const metrics = rec?.metrics || {};
      const wall = wallSeconds(rec);
      const t = typeof metrics.turns === "number" ? metrics.turns : 0;
      turns.push(t);
      if (success && wall > 0) wallsPass.push(wall);
      inTok += metrics.input_tokens || 0;
      outTok += metrics.output_tokens || 0;

      rows.push({
        caseId: `${arm.caseId}/${arm.condition}`,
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
        baseCaseId: arm.caseId,
        rule: arm.group,
        arm: arm.condition,
        model: rec?.model,
        lang: langCodeFromCondition(arm.condition),
        toolFailures: 0,
        toolCalls: metrics.tool_calls || 0,
        checksSummary: (arm.failed_checks || []).join(", "),
        finalResponse: "",
        runGroupId: rec?.run_group_id,
        runSuccess: rec?.run_success,
        outcomeScore: rec?.outcome?.score ?? null,
        record: arm.fileName,
        runHash: arm.runHash,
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
      suite: `VANTA-vu-pr@${SOURCE_COMMIT}`,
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
  const v2 = byGroup.V2 || [];
  const v3 = byGroup.V3 || [];
  const v32 = byGroup["V3.2"] || [];
  const v36 = byGroup["V3.6"] || [];
  const v3Pass = [...v3, ...v32, ...v36].filter((a) => a.status === "pass").length;
  const v3Fail = v3.length + v32.length + v36.length - v3Pass;

  const report = {
    title: "EDU leak-fix · latest",
    blurb:
      "Opaque Moodle IDs · latest arm per condition · V2/V3 headed suite after seed leak-fix.",
    audience:
      "Engineers/researchers — current suite status without opening result folders.",
    resultsHeadline: [
      `Overall: ${honestPass} pass / ${honestFail} fail of ${totalCases} arms (latest-per-arm).`,
      `V2: ${v2.filter((a) => a.status === "pass").length} pass / ${v2.filter((a) => a.status !== "pass").length} fail.`,
      `V3 family: ${v3Pass} pass / ${v3Fail} fail (V3 ${v3.length} · V3.2 ${v32.length} · V3.6 ${v36.length}).`,
      `Failure types: ${agentFails} agent · ${systemFails} system.`,
      `Source: VANTA PR #98 leak-fix commit 4732c41 · results commit ${SOURCE_COMMIT} (197 newest leak-fix JSONs; 86 V2/V3 arms on this card).`,
    ],
    layers: [
      {
        level: "Overview",
        title: "What this suite is",
        body: "Headed re-run of every V2/V3 case whose seed files were modified for opaque Moodle IDs. One newest result JSON per arm from the leak-fix keep set. Classic 19 EDU A/B cases stay off this card.",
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
    title: "EDU leak-fix · latest",
    subtitle:
      "Opaque Moodle IDs · V2/V3 · latest-per-arm · gpt-6.1-terra headed",
    experiment: SLUG,
    harness: "openai_direct headed · VANTA-vu-pr leak-fix",
    updatedAt,
    source: `VANTA-vu-pr@${SOURCE_COMMIT}`,
    worktreeHint:
      `VANTA-vu-pr · feature/edu-combine-v3-onto-pr90 · 4732c41 leak-fix · ${SOURCE_COMMIT} results`,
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
  const next = [summary, ...registry.filter((e) => e.slug !== SLUG)];
  fs.writeFileSync(REGISTRY, JSON.stringify(next, null, 2) + "\n");

  console.log(
    JSON.stringify(
      {
        slug: SLUG,
        source: SOURCE_COMMIT,
        totalCases,
        honestPass,
        honestFail,
        systemFails,
        agentFails,
        out: OUT,
        previousCommitted: fs.existsSync(committedIndex),
      },
      null,
      2,
    ),
  );
}

main();
