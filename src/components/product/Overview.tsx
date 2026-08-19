/**
 * Overview —— 默认产品模式（对应 spec MODE A）。
 *
 * 第一屏只回答三件事：看哪个国家？看什么指标？几十年发生了什么？
 * 主图是真实长期轨迹（line/area），不出现 composite / 权重 / Phase 编号 / 模拟警告。
 */

import { useProductStore } from "./store";
import {
  CORE_SNAPSHOT_INDICATORS,
  countryNameEn,
  countryNameZh,
  formatValue,
  getChangeSince,
  getLatest,
  getSeries,
  PRODUCT_COUNTRIES,
  PRODUCT_INDICATOR_MAP,
  REAL_DATA_SOURCE,
} from "../../data/product/realProductData";
import { EVENTS } from "../../data/events";
import { COUNTRY_COLORS, STATUS_LABEL, TrajectoryChart, type ChartEvent } from "./TrajectoryChart";

const GROUP_LABELS: Record<string, string> = {
  economy: "经济",
  health: "健康",
  population: "人口",
};

function countryEvents(code: string, start: number, end: number): ChartEvent[] {
  return EVENTS.filter((e) => e.countryCode === code && e.year >= start && e.year <= end).map((e) => ({
    year: e.year,
    title: e.title,
    countryCode: e.countryCode,
  }));
}

export function Overview() {
  const primaryCountry = useProductStore((s) => s.primaryCountry);
  const metric = useProductStore((s) => s.metric);
  const yearRange = useProductStore((s) => s.yearRange);
  const showEvents = useProductStore((s) => s.showEvents);
  const setPrimaryCountry = useProductStore((s) => s.setPrimaryCountry);
  const setMetric = useProductStore((s) => s.setMetric);
  const applyYearPreset = useProductStore((s) => s.applyYearPreset);
  const toggleEvents = useProductStore((s) => s.toggleEvents);
  const openDrawer = useProductStore((s) => s.openDrawer);

  const ind = PRODUCT_INDICATOR_MAP[metric];
  const latest = getLatest(metric, primaryCountry);
  const series = [
    {
      name: countryNameZh(primaryCountry),
      countryCode: primaryCountry,
      color: COUNTRY_COLORS[primaryCountry] ?? "#4ea1ff",
      points: getSeries(metric, primaryCountry, yearRange.start, yearRange.end),
    },
  ];
  const events = showEvents ? countryEvents(primaryCountry, yearRange.start, yearRange.end) : [];

  const groups = ["economy", "health", "population"] as const;

  return (
    <div className="pv-overview">
      <section className="pv-hero">
        <div className="pv-hero-top">
          <div className="pv-country-switch" role="group" aria-label="选择国家">
            {PRODUCT_COUNTRIES.map((c) => (
              <button
                key={c.code}
                className={primaryCountry === c.code ? "active" : ""}
                onClick={() => setPrimaryCountry(c.code)}
                aria-pressed={primaryCountry === c.code}
              >
                {c.nameZh}
              </button>
            ))}
          </div>
          <button
            className="pv-evidence-btn"
            onClick={() => openDrawer(metric, primaryCountry)}
          >
            查看数据证据
          </button>
        </div>

        <div className="pv-hero-title">
          <h1>{ind?.nameZh ?? metric}</h1>
          <div className="pv-hero-title-en">{ind?.nameEn}</div>
          <div className="pv-hero-meta">
            <span className="pv-pill-real">真实数据</span>
            <span className="pv-muted">
              {REAL_DATA_SOURCE} · {yearRange.start}–{yearRange.end}
            </span>
          </div>
        </div>

        <div className="pv-controls">
          <div className="pv-metric-switch" role="group" aria-label="选择指标">
            {groups.map((g) => {
              const inds = Object.values(PRODUCT_INDICATOR_MAP).filter((i) => i.group === g);
              if (!inds.length) return null;
              return (
                <div className="pv-metric-group" key={g}>
                  <span className="pv-metric-group-label">{GROUP_LABELS[g]}</span>
                  <div className="pv-metric-group-btns">
                    {inds.map((i) => (
                      <button
                        key={i.id}
                        className={metric === i.id ? "active" : ""}
                        onClick={() => setMetric(i.id)}
                        aria-pressed={metric === i.id}
                      >
                        {i.shortZh}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="pv-time-switch" role="group" aria-label="时间范围">
            <span className="pv-muted">时间</span>
            <button className={yearRange.start === 2000 && yearRange.end === 2023 ? "active" : ""} onClick={() => applyYearPreset("all")}>
              全部
            </button>
            <button className={yearRange.start === 2004 ? "active" : ""} onClick={() => applyYearPreset("20y")}>
              近 20 年
            </button>
            <button className={yearRange.start === 2014 ? "active" : ""} onClick={() => applyYearPreset("10y")}>
              近 10 年
            </button>
            <label className="pv-event-toggle">
              <input type="checkbox" checked={showEvents} onChange={toggleEvents} /> 历史背景标记
            </label>
          </div>
        </div>
      </section>

      <section className="pv-chart-section">
        <TrajectoryChart
          series={series}
          unit={ind?.unit ?? ""}
          format={ind?.format ?? "number"}
          events={events}
          onSelectYear={() => openDrawer(metric, primaryCountry)}
        />
        {showEvents && (
          <p className="pv-footnote">
            时间轴标记为示意性历史背景（演示数据），仅作时间上下文，不构成因果结论。
          </p>
        )}
      </section>

      <section className="pv-snapshot">
        <div className="pv-snapshot-head">发展快照 · 独立指标（不加权、不综合）</div>
        <div className="pv-snapshot-cards">
          {CORE_SNAPSHOT_INDICATORS.map((cid) => {
            const ci = PRODUCT_INDICATOR_MAP[cid];
            const lat = getLatest(cid, primaryCountry);
            const chg = getChangeSince(cid, primaryCountry, 2000);
            const fmt = ci?.format ?? "number";
            return (
              <div className="pv-snap-card" key={cid}>
                <div className="pv-snap-name">{ci?.shortZh}</div>
                <div className="pv-snap-value">{formatValue(lat.value, fmt)}</div>
                <div className="pv-snap-sub">
                  {lat.year ? `最新观测 ${lat.year}` : "无观测"}
                </div>
                {chg ? (
                  <div className="pv-snap-chg">
                    自 {chg.fromYear}：
                    <b>
                      {chg.absChange >= 0 ? "+" : ""}
                      {formatValue(chg.absChange, fmt)}
                    </b>
                  </div>
                ) : (
                  <div className="pv-snap-chg pv-prov-muted">变化不可用</div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
