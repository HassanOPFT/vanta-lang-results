import type { CaseRow, LanguageDetail, LanguageSummary } from "@/lib/types";

export type ExperimentSummary = {
  slug: string;
  title: string;
  subtitle: string;
  updatedAt: string;
  languageCount: number;
  passRate: number;
  honestPass: number;
  honestFail: number;
  systemFails: number;
  agentFails: number;
  subtaskPass?: number;
  subtaskTotal?: number;
  episodePassRate?: number;
};

export type ExperimentCluster = {
  caseId: string;
  failCount: number;
  langs: string[];
  dominantRootCause: string;
  failureClass: string;
  failureSummary: string;
  proposedFix: string;
  shouldFixSystem: string;
  examples: Array<{
    condition: string;
    record?: string;
    rootCause?: string;
  }>;
};

export type ExperimentLangSummary = {
  code: string;
  condition: string;
  display: string;
  cases: number;
  honestPass: number;
  honestFail: number;
  passRate: number;
  episodePassRate?: number;
  subtaskPass?: number;
  subtaskTotal?: number;
  subtaskPassRate?: number;
  meanWallPass: number | null;
  meanTurns: number;
  totalInputTokens: number;
  totalOutputTokens: number;
  issueCount: number;
  suite: string;
};

export type ExperimentReportLayer = {
  level: string;
  title: string;
  body: string;
};

export type ExperimentReportFlow = {
  id: string;
  title: string;
  mermaid: string;
};

export type ExperimentCaseCatalogRow = {
  rule: string;
  caseId: string;
  setup?: string;
  how?: string;
  enA: string;
  enB: string;
  srA?: string;
  srB?: string;
  arA: string;
  arB: string;
  tldr: string;
};

export type ExperimentFindingsTable = {
  title: string;
  columns: string[];
  rows: string[][];
  emphasizeLastRow?: boolean;
};

export type ExperimentFindingsSection = {
  title: string;
  paragraphs?: string[];
  tables?: ExperimentFindingsTable[];
};

export type ExperimentFindings = {
  tldr: string;
  tables: ExperimentFindingsTable[];
  sections: ExperimentFindingsSection[];
};

export type ExperimentReport = {
  title: string;
  blurb: string;
  audience?: string;
  layers: ExperimentReportLayer[];
  flows: ExperimentReportFlow[];
  resultsHeadline?: string[];
  findings?: ExperimentFindings;
  caseCatalog?: ExperimentCaseCatalogRow[];
  toolCount?: {
    total: number;
    session: number;
    moodleWs: number;
    note?: string;
  };
  stockGapCases?: string[];
};

export type ExperimentTool = {
  name: string;
  description: string;
  kind: "session" | "moodle";
};

export type ExperimentLangBreakdownBucket = {
  language: string;
  code: string;
  pass: number;
  fail: number;
  total: number;
  passRate: number;
};

export type ExperimentLanguageBreakdown = {
  byLanguage: Record<string, ExperimentLangBreakdownBucket>;
  overall: {
    pass: number;
    fail: number;
    total: number;
    passRate: number;
  };
};

export type ExperimentTaskItemStat = {
  id: string;
  pass: number;
  fail: number;
  unknown: number;
  total: number;
  passRate: number;
};

export type ExperimentEpisodeTasks = {
  baseCaseId: string;
  title: string;
  group: string;
  armCount: number;
  episodePass: number;
  episodeFail: number;
  episodeTotal: number;
  episodePassRate: number;
  subtaskPass?: number;
  subtaskFail?: number;
  subtaskTotal?: number;
  subtaskPassRate?: number;
  itemSource?: string | null;
  items: ExperimentTaskItemStat[];
  arms?: Array<{
    caseId: string;
    lang: string;
    success: boolean;
    record: string;
    tasks: Array<{
      id: string;
      passed: boolean | null;
      label?: string | null;
    }>;
  }>;
};

export type ExperimentTaskBreakdown = {
  episodes: ExperimentEpisodeTasks[];
};

export type ExperimentIndex = {
  slug: string;
  title: string;
  subtitle: string;
  experiment: string;
  harness: string;
  updatedAt: string;
  languageCount: number;
  totalCases: number;
  honestPass: number;
  honestFail: number;
  passRate: number;
  episodePassRate?: number;
  subtaskPass?: number;
  subtaskTotal?: number;
  subtaskPassRate?: number;
  systemFails: number;
  agentFails: number;
  unknownFails: number;
  languages: ExperimentLangSummary[];
  clusters: ExperimentCluster[];
  headlineFindings: string[];
  worktreeHint?: string;
  languageBreakdown?: ExperimentLanguageBreakdown;
  subtaskLanguageBreakdown?: ExperimentLanguageBreakdown;
  /** Flat agent tool list (Moodle WS API track). */
  tools?: ExperimentTool[];
  toolCount?: number;
  /** Optional narrative report (API track, etc.). */
  report?: ExperimentReport;
};

export type ExperimentFail = {
  code: string;
  condition: string;
  display: string;
  caseId: string;
  run_hash?: string;
  group?: string;
  failure_class?: string;
  failure_summary?: string;
  should_fix_system?: string;
  proposed_fix?: string;
  root_cause?: string;
  confidence?: string;
  backend?: string;
  failed_checks?: string;
  bad_kwarg?: string;
  dataclass?: string;
  poison_lang_file?: string;
  record?: string;
  suite?: string;
};

export type ExperimentLangDetail = ExperimentLangSummary & {
  rows: Array<{
    caseId: string;
    conditionId: string;
    success: boolean;
    rawSuccess?: boolean;
    turns: number;
    wallClockSeconds: number;
    hasWallClockSeconds: boolean;
    inputTokens: number;
    outputTokens: number;
    validationIssues?: string;
    failureClass?: string;
    failureSummary?: string;
    shouldFixSystem?: string;
    proposedFix?: string;
    rootCause?: string;
    backend?: string;
    baseCaseId?: string;
    rule?: string;
    arm?: string;
    setup?: string;
    how?: string;
    prompt?: string;
    model?: string;
    lang?: string;
    toolFailures?: number;
    toolCalls?: number;
    checksSummary?: string;
    finalResponse?: string;
    runGroupId?: string;
    runSuccess?: boolean;
    outcomeScore?: number | null;
    record?: string;
    tasks?: Array<{
      id: string;
      passed: boolean | null;
      label?: string | null;
    }>;
    taskPass?: number;
    taskTotal?: number;
  }>;
};

export function toLanguageDetail(lang: ExperimentLangDetail): LanguageDetail {
  const rows: CaseRow[] = lang.rows.map((r) => ({
    caseId: r.caseId,
    conditionId: r.conditionId,
    success: r.success,
    rawSuccess: r.rawSuccess ?? r.success,
    turns: r.turns,
    wallClockSeconds: r.wallClockSeconds,
    hasWallClockSeconds: r.hasWallClockSeconds,
    inputTokens: r.inputTokens,
    outputTokens: r.outputTokens,
    validationIssues: r.validationIssues || "",
    failureClass: r.failureClass,
    failureSummary: r.failureSummary,
    shouldFixSystem: r.shouldFixSystem,
    proposedFix: r.proposedFix,
    backend: r.backend,
    baseCaseId: r.baseCaseId,
    rule: r.rule,
    arm: r.arm,
    setup: r.setup,
    how: r.how,
    prompt: r.prompt,
    model: r.model,
    lang: r.lang,
    toolFailures: r.toolFailures,
    toolCalls: r.toolCalls,
    checksSummary: r.checksSummary,
    finalResponse: r.finalResponse,
    runGroupId: r.runGroupId,
    runSuccess: r.runSuccess,
    outcomeScore: r.outcomeScore,
    record: r.record,
  }));
  return {
    condition: lang.condition,
    display: lang.display,
    cases: lang.cases,
    honestPass: lang.honestPass,
    honestFail: lang.honestFail,
    passRate: lang.passRate,
    meanWallPass: lang.meanWallPass,
    meanTurns: lang.meanTurns,
    totalInputTokens: lang.totalInputTokens,
    totalOutputTokens: lang.totalOutputTokens,
    issueCount: lang.issueCount,
    rows,
  };
}

const GROUPED_EXPERIMENT_SLUGS = new Set([
  "edu-leakfix-headed",
  "edu-leakfix-latest",
]);

export function isGroupedExperiment(slug: string): boolean {
  return GROUPED_EXPERIMENT_SLUGS.has(slug);
}

export function toLanguageSummaries(
  languages: ExperimentLangSummary[],
): LanguageSummary[] {
  return languages.map((l) => ({
    condition: l.condition,
    display: l.display,
    cases: l.cases,
    honestPass: l.honestPass,
    honestFail: l.honestFail,
    passRate: l.passRate,
    meanWallPass: l.meanWallPass,
    meanTurns: l.meanTurns,
    totalInputTokens: l.totalInputTokens,
    totalOutputTokens: l.totalOutputTokens,
    issueCount: l.issueCount,
  }));
}

/** Static JSON lives under /data/experiments so it does not shadow App Router routes. */
const EXPERIMENTS_DATA = "/data/experiments";

export async function loadExperimentRegistry(): Promise<ExperimentSummary[]> {
  const res = await fetch(`${EXPERIMENTS_DATA}/index.json`, {
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`experiments registry HTTP ${res.status}`);
  return res.json();
}

export async function loadExperiment(slug: string): Promise<ExperimentIndex> {
  const res = await fetch(`${EXPERIMENTS_DATA}/${slug}/index.json`, {
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`experiment ${slug} HTTP ${res.status}`);
  return res.json();
}

export async function loadExperimentFails(
  slug: string,
): Promise<ExperimentFail[]> {
  const res = await fetch(`${EXPERIMENTS_DATA}/${slug}/fails.json`, {
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`experiment fails ${slug} HTTP ${res.status}`);
  return res.json();
}

export async function loadExperimentLang(
  slug: string,
  condition: string,
): Promise<ExperimentLangDetail> {
  const res = await fetch(`${EXPERIMENTS_DATA}/${slug}/${condition}.json`, {
    cache: "no-store",
  });
  if (!res.ok)
    throw new Error(`experiment lang ${condition} HTTP ${res.status}`);
  return res.json();
}

export async function loadExperimentLanguages(
  slug: string,
  conditions: string[],
): Promise<ExperimentLangDetail[]> {
  return Promise.all(conditions.map((c) => loadExperimentLang(slug, c)));
}

export async function loadExperimentTasks(
  slug: string,
): Promise<ExperimentTaskBreakdown | null> {
  const res = await fetch(`${EXPERIMENTS_DATA}/${slug}/tasks.json`, {
    cache: "no-store",
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`experiment tasks ${slug} HTTP ${res.status}`);
  return res.json();
}
