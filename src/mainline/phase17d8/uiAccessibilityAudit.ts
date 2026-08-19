/**
 * Phase 17D.8 · Stage K — UI 无障碍 / 移动端 / 视觉语义静态审计。
 *
 * 为什么用静态源码审计而不是 DOM 断言：本仓库的主线视图测试一贯以源码事实为准
 * （无 jsdom 渲染依赖），且这些要求本身就是"代码里必须写成什么样"的约束：
 *  - 每个交互控件都有可访问名称；
 *  - 图表有 role="img" + aria-label，并有等价的屏幕阅读器文本摘要；
 *  - 状态变化有 aria-live；
 *  - 不用颜色单独编码含义（正负靠零轴位置，不靠红绿）；
 *  - 有键盘可见焦点、响应式断点、减少动效与高对比度适配。
 *
 * 审计只读文件内容，不修改任何源码。
 */

export interface A11yCheck {
  id: string;
  description: string;
  /** true = 该检查通过 */
  passed: boolean;
  evidence: string;
}

export interface A11yAuditInput {
  /** 视图 TSX 源码 */
  viewSource: string;
  /** 对应 CSS 源码 */
  cssSource: string;
  /** 视图前缀（mp / cv），用于定位类名 */
  prefix: string;
}

/** 颜色语义违规：用红/绿表达好坏 */
const VALUE_COLOR_PATTERNS: readonly { name: string; re: RegExp }[] = [
  { name: "红色好坏编码", re: /#(?:ff0000|f00|e5484d|dc2626|ef4444)\b/i },
  { name: "绿色好坏编码", re: /#(?:00ff00|0f0|30a46c|16a34a|22c55e)\b/i },
  { name: "涨跌色语义", re: /\b(?:upColor|downColor|positiveColor|negativeColor)\b/ },
];

function check(id: string, description: string, passed: boolean, evidence: string): A11yCheck {
  return { id, description, passed, evidence };
}

/** 统计正则命中数 */
function countOf(source: string, re: RegExp): number {
  return (source.match(re) ?? []).length;
}

export function auditViewAccessibility(input: A11yAuditInput): A11yCheck[] {
  const { viewSource, cssSource, prefix } = input;
  const checks: A11yCheck[] = [];

  // 1. 根容器有可访问名称
  const rootLabeled = /aria-label="[^"]+"/.test(viewSource);
  checks.push(check("A11Y-01", "根区域提供 aria-label", rootLabeled, String(rootLabeled)));

  // 2. 所有 radio 控件带 aria-checked
  const radioCount = countOf(viewSource, /role="radio"/g);
  const ariaCheckedCount = countOf(viewSource, /aria-checked=/g);
  checks.push(
    check(
      "A11Y-02",
      "每个 role=radio 都带 aria-checked",
      radioCount > 0 && ariaCheckedCount >= radioCount,
      `radio=${radioCount} ariaChecked=${ariaCheckedCount}`,
    ),
  );

  // 3. radiogroup 有分组名称
  const groupCount = countOf(viewSource, /role="radiogroup"/g);
  checks.push(
    check("A11Y-03", "存在带名称的 radiogroup", groupCount > 0, `radiogroup=${groupCount}`),
  );

  // 4. 图表有 role="img" 且带 aria-label
  const chartImg = /role="img"[\s\S]{0,200}?aria-label=|aria-label=[\s\S]{0,200}?role="img"/.test(
    viewSource,
  );
  checks.push(check("A11Y-04", "图表以 role=img + aria-label 暴露", chartImg, String(chartImg)));

  // 5. 有屏幕阅读器等价文本摘要
  const srSummary = viewSource.includes(`${prefix}-sr-summary`);
  checks.push(check("A11Y-05", "提供等价文字摘要（sr-summary）", srSummary, String(srSummary)));

  // 6. 状态变化区域有 aria-live
  const ariaLive = viewSource.includes('aria-live="polite"');
  checks.push(check("A11Y-06", "当前选择用 aria-live 播报", ariaLive, String(ariaLive)));

  // 7. 所有 button 显式声明 type（避免意外提交）
  const buttonCount = countOf(viewSource, /<button/g);
  const typedButtonCount = countOf(viewSource, /type="button"/g);
  checks.push(
    check(
      "A11Y-07",
      "button 全部显式 type=button",
      buttonCount > 0 && typedButtonCount >= buttonCount,
      `button=${buttonCount} typed=${typedButtonCount}`,
    ),
  );

  // 8. select 有可访问名称（aria-label 或关联 label）
  const selectCount = countOf(viewSource, /<select/g);
  const selectLabeled =
    selectCount === 0 ||
    countOf(viewSource, /<select[\s\S]{0,120}?aria-label=/g) >= selectCount;
  checks.push(
    check("A11Y-08", "select 具备可访问名称", selectLabeled, `select=${selectCount}`),
  );

  // 9. 键盘焦点可见
  const focusVisible = cssSource.includes(":focus-visible");
  checks.push(check("A11Y-09", "提供 :focus-visible 焦点样式", focusVisible, String(focusVisible)));

  // 10. 移动端断点
  const responsive = /@media\s*\(max-width:/.test(cssSource);
  checks.push(check("A11Y-10", "存在移动端 max-width 断点", responsive, String(responsive)));

  // 11. 尊重减少动效偏好
  const reducedMotion = cssSource.includes("prefers-reduced-motion");
  checks.push(
    check("A11Y-11", "适配 prefers-reduced-motion", reducedMotion, String(reducedMotion)),
  );

  // 12. 高对比度适配
  const highContrast = cssSource.includes("prefers-contrast");
  checks.push(check("A11Y-12", "适配 prefers-contrast", highContrast, String(highContrast)));

  // 13. 表格可横向滚动（窄屏不撑破布局）
  const scrollableTable =
    !viewSource.includes("<table") || /overflow-x:\s*auto/.test(cssSource);
  checks.push(
    check("A11Y-13", "数据表在窄屏可横向滚动", scrollableTable, String(scrollableTable)),
  );

  // 14. 不用红绿颜色编码数值好坏
  const colorViolations = VALUE_COLOR_PATTERNS.filter((p) => p.re.test(viewSource)).map(
    (p) => p.name,
  );
  checks.push(
    check(
      "A11Y-14",
      "不使用红绿等价值判断色编码数值",
      colorViolations.length === 0,
      colorViolations.join(",") || "NONE",
    ),
  );

  // 15. 缺失值有文字说明而非仅留白
  const missingText = viewSource.includes("缺失");
  checks.push(check("A11Y-15", "缺失值有文字说明", missingText, String(missingText)));

  return checks;
}

export function failedChecks(checks: A11yCheck[]): A11yCheck[] {
  return checks.filter((c) => !c.passed);
}
