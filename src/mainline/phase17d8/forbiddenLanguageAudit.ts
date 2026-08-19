/**
 * Phase 17D.8 — 禁用语言静态审计（Forbidden Language Audit）。
 *
 * 作用域**严格限定**在真实主线 Pilot 与跨国比较实验的代码 / 文档 / 导出文案，
 * 不扫描历史研究材料、归档报告、模拟数据阶段的产物（那些是研究记录，
 * 不是对外展示文案，误伤会破坏历史可追溯性）。
 *
 * 判定原则：
 *  1. 命中禁用模式 → 候选违规；
 *  2. 若同一行存在**否定/声明守卫**（如"禁止"、"不得"、"不构成"、"违规示例"），
 *     说明该行是在**声明禁令本身**，不算违规；
 *  3. 契约声明文件（本文件与 indicatorSemanticContract.ts）整文件豁免，
 *     因为它们的职责就是列举禁用语。
 *
 * 本模块是纯函数，不做文件 IO；文件遍历由 scripts/phase17d8/forbidden-language-scan.mjs 负责。
 */

export type ForbiddenPatternId =
  | "LEADING_LAGGING"
  | "SUPERLATIVE_BEST_WORST"
  | "COMPOSITE_NATIONAL_POWER"
  | "WELFARE_IMPROVEMENT_CLAIM"
  | "LIVING_STANDARD_CLAIM"
  | "CAUSAL_POLICY_ATTRIBUTION"
  | "CAUSAL_CRISIS_ATTRIBUTION"
  | "INDUSTRIALIZATION_RANKING"
  | "FERTILITY_VALUE_JUDGEMENT"
  | "EXPLICIT_RANKING"
  | "SCORING_OR_GRADING";

export interface ForbiddenPattern {
  id: ForbiddenPatternId;
  /** 正则（全局无状态使用，调用处每次新建 lastIndex=0） */
  pattern: RegExp;
  /** 中文说明 */
  reason: string;
}

/**
 * 禁用模式清单（冻结）。
 * 新增模式视为审计口径变更，需同步更新 docs/phase17d8 与测试。
 */
export const FORBIDDEN_PATTERNS: readonly ForbiddenPattern[] = [
  {
    id: "LEADING_LAGGING",
    pattern: /领先|落后于|发展落后|相对落后/,
    reason: "「领先 / 落后」是国家优劣判断，本项目为描述性视图，不作此类评价。",
  },
  {
    id: "SUPERLATIVE_BEST_WORST",
    pattern: /最好的国家|最差的国家|表现最好|表现最差|最优国家|最劣/,
    reason: "最高级优劣措辞构成隐性排名。",
  },
  {
    id: "COMPOSITE_NATIONAL_POWER",
    pattern: /综合实力|综合国力|综合发展水平|综合评价得分/,
    reason: "单一指标不能代表综合实力；本项目不做 composite。",
  },
  {
    id: "WELFARE_IMPROVEMENT_CLAIM",
    pattern: /福利提高|福利水平提高|福利改善说明|社会福利上升/,
    reason: "人均 GDP 等产出指标不能推断社会福利变化。",
  },
  {
    id: "LIVING_STANDARD_CLAIM",
    pattern: /生活水平提高|生活水平上升|生活质量提高|生活质量改善/,
    reason: "宏观产出或健康指标不能直接推断生活水平 / 生活质量。",
  },
  {
    id: "CAUSAL_POLICY_ATTRIBUTION",
    pattern: /政策导致|由政策带来|政策带来的提升|改革导致|得益于政策|归功于政策/,
    reason: "本项目不提供因果解释，禁止把曲线变化归因于政策。",
  },
  {
    id: "CAUSAL_CRISIS_ATTRIBUTION",
    pattern: /危机导致|疫情导致|战争导致|因危机而下降|因疫情而下降/,
    reason: "本项目不提供因果解释，禁止把曲线变化归因于外部事件。",
  },
  {
    id: "INDUSTRIALIZATION_RANKING",
    pattern: /工业化程度排名|工业化水平排名|工业化排名|工业占比越高越/,
    reason: "工业份额是结构量，不能推断工业化程度高低或排名。",
  },
  {
    id: "FERTILITY_VALUE_JUDGEMENT",
    pattern: /生育率越高越好|生育率越低越好|生育率下降是好事|生育率下降是坏事|生育危机/,
    reason: "总和生育率无默认价值方向，禁止价值判断。",
  },
  {
    id: "EXPLICIT_RANKING",
    pattern: /排名第|排行榜|名列前茅|位居第[一二三四五六七八九十\d]/,
    reason: "本项目不排名。",
  },
  {
    id: "SCORING_OR_GRADING",
    pattern: /发展评分|发展得分|国家评级|发展等级评定|综合打分/,
    reason: "本项目不评分、不评级。",
  },
];

/**
 * 否定 / 声明守卫：同一行出现这些词，说明该行在声明禁令或作否定陈述，不算违规。
 */
export const NEGATION_GUARDS: readonly string[] = [
  "禁止",
  "不得",
  "不能",
  "不可",
  "不构成",
  "不作",
  "不做",
  "不是",
  "不代表",
  "不等同",
  "不据此",
  "不提供",
  "不包含",
  "不允许",
  "不使用",
  "不采用",
  "不出现",
  "不用于",
  "不反映",
  "不推断",
  "不排名",
  "不评分",
  "不评级",
  "禁用",
  "避免",
  "违规示例",
  "反例",
  "forbidden",
  "FORBIDDEN",
  "must not",
  "MUST_NOT",
];

/** 整文件豁免：这些文件的职责就是列举禁用语 */
export const DECLARATION_FILE_SUFFIXES: readonly string[] = [
  "src/mainline/phase17d8/forbiddenLanguageAudit.ts",
  "src/mainline/phase17d8/indicatorSemanticContract.ts",
  "tests/phase17d8/semantic-contract.test.ts",
  "tests/phase17d8/forbidden-language.test.ts",
  "docs/phase17d8/phase17d8-semantic-contract.md",
];

/**
 * 审计作用域（相对仓库根，冻结）。
 * 仅包含真实主线 Pilot 与跨国比较实验的**对外展示链路**代码与文档。
 * 明确不含：docs/archive、docs/phase6..phase17c*（历史研究材料）、
 * reports/**（研究记录）、data/**（原始与 curated 数据）。
 */
export const AUDIT_SCOPE_DIRS: readonly string[] = [
  "src/mainline/phase17d6",
  "src/mainline/phase17d7",
  "src/mainline/phase17d8",
  "docs/phase17d6",
  "docs/phase17d7",
  "docs/phase17d8",
];

/** 参与审计的文件扩展名 */
export const AUDIT_FILE_EXTENSIONS: readonly string[] = [".ts", ".tsx", ".css", ".md"];

/** 路径是否落在审计作用域内 */
export function isInAuditScope(relativePath: string): boolean {
  const normalized = normalizePath(relativePath);
  if (!AUDIT_FILE_EXTENSIONS.some((ext) => normalized.endsWith(ext))) {
    return false;
  }
  return AUDIT_SCOPE_DIRS.some((dir) => normalized.startsWith(`${dir}/`));
}

export interface ForbiddenLanguageViolation {
  filePath: string;
  line: number;
  patternId: ForbiddenPatternId;
  matchedText: string;
  lineText: string;
  reason: string;
}

/** 归一化路径分隔符，便于跨平台后缀比较 */
export function normalizePath(filePath: string): string {
  return filePath.replace(/\\/g, "/");
}

/** 是否为整文件豁免的声明文件 */
export function isDeclarationFile(filePath: string): boolean {
  const normalized = normalizePath(filePath);
  return DECLARATION_FILE_SUFFIXES.some((suffix) => normalized.endsWith(suffix));
}

/** 该行是否带否定 / 声明守卫 */
export function hasNegationGuard(lineText: string): boolean {
  return NEGATION_GUARDS.some((guard) => lineText.includes(guard));
}

/**
 * 是否为列表项行（Markdown `- / * / + / 1.` 或 JSX/HTML `<li>`）。
 * 用于"禁令块继承"：`**禁止**：` 之后的列表项属于禁令声明本身。
 */
export function isListItemLine(lineText: string): boolean {
  return /^\s*(?:[-*+]\s|\d+[.)]\s|<li[\s>])/.test(lineText);
}

/**
 * 审计单个文件内容。
 * @param filePath 用于报告与豁免判定的路径（可为相对路径）
 * @param content 文件全文
 */
export function auditFileContent(filePath: string, content: string): ForbiddenLanguageViolation[] {
  if (isDeclarationFile(filePath)) {
    return [];
  }

  const violations: ForbiddenLanguageViolation[] = [];
  const lines = content.split(/\r?\n/);

  // 禁令块状态：某行声明了禁令（含守卫词）后，紧随其后的列表项继承该守卫；
  // 空行不改变状态；任何非列表且无守卫的正文行会重置状态。
  let blockGuardActive = false;

  lines.forEach((lineText, index) => {
    const ownGuard = hasNegationGuard(lineText);
    if (ownGuard) {
      blockGuardActive = true;
      return;
    }
    if (lineText.trim() === "") {
      return;
    }
    if (isListItemLine(lineText)) {
      if (blockGuardActive) {
        return;
      }
    } else {
      blockGuardActive = false;
    }

    for (const { id, pattern, reason } of FORBIDDEN_PATTERNS) {
      const match = lineText.match(pattern);
      if (match) {
        violations.push({
          filePath: normalizePath(filePath),
          line: index + 1,
          patternId: id,
          matchedText: match[0],
          lineText: lineText.trim().slice(0, 200),
          reason,
        });
      }
    }
  });

  return violations;
}

/** 批量审计（内存内，供测试直接调用） */
export function auditFiles(
  files: readonly { filePath: string; content: string }[],
): ForbiddenLanguageViolation[] {
  return files.flatMap(({ filePath, content }) => auditFileContent(filePath, content));
}
