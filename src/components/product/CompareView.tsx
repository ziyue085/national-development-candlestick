/**
 * CompareView —— 国家对比模式（对应 spec MODE A 子模式）。
 *
 * 结构改为：Compare Toolbar（已选国家 chips + 添加国家 + 指标 + 时间 + 事件 + 证据）
 * + 主图。不再使用分栏式零散控件。
 * 只保留真实数据；最多 4 国（真实数据覆盖的 4 国）。默认不四国全叠，用户点选。
 */

import { useEffect, useRef, useState } from "react";
import { useProductStore } from "./store";
import {
  countryNameZh,
  getSeries,
  PRODUCT_COUNTRIES,
  PRODUCT_INDICATOR_MAP,
} from "../../data/product/realProductData";
import { EVENTS } from "../../data/events";
import { COUNTRY_COLORS, TrajectoryChart, type ChartEvent } from "./TrajectoryChart";

const GROUP_LABELS: Record<string, string> = { economy: "经济", health: "健康", population: "人口" };

export function CompareView() {
  const compareCountries = useProductStore((s) => s.compareCountries);
  const compareMetric = useProductStore((s) => s.compareMetric);
  const compareYearRange = useProductStore((s) => s.compareYearRange);
  const compareShowEvents = useProductStore((s) => s.compareShowEvents);
  const toggleCompareCountry = useProductStore((s) => s.toggleCompareCountry);
  const setCompareMetric = useProductStore((s) => s.setCompareMetric);
  const applyCompareYearPreset = useProductStore((s) => s.applyCompareYearPreset);
  const toggleCompareEvents = useProductStore((s) => s.toggleCompareEvents);
  const openDrawer = useProductStore((s) => s.openDrawer);

  const [addOpen, setAddOpen] = useState(false);
  const addRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!addOpen) return;
    const onDoc = (e: MouseEvent) => {
      if (addRef.current && !addRef.current.contains(e.target as Node)) setAddOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [addOpen]);

  const ind = PRODUCT_INDICATOR_MAP[compareMetric];
  const series = compareCountries.map((code) => ({
    name: countryNameZh(code),
    countryCode: code,
    color: COUNTRY_COLORS[code] ?? "#4ea1ff",
    points: getSeries(compareMetric, code, compareYearRange.start, compareYearRange.end),
  }));
  const events: ChartEvent[] = compareShowEvents
    ? EVENTS.filter(
        (e) =>
          compareCountries.includes(e.countryCode) &&
          e.year >= compareYearRange.start &&
          e.year <= compareYearRange.end
      ).map((e) => ({ year: e.year, title: e.title, countryCode: e.countryCode }))
    : [];

  const groups = ["economy", "health", "population"] as const;
  const available = PRODUCT_COUNTRIES.filter((c) => !compareCountries.includes(c.code));

  return (
    <div className="pv-compare">
      <section className="pv-compare-toolbar">
        <div className="pv-compare-countries">
          {compareCountries.map((code) => (
            <span className="country-chip" key={code}>
              {countryNameZh(code)}
              {compareCountries.length > 1 && (
                <span
                  className="x"
                  role="button"
                  tabIndex={0}
                  aria-label={`移除 ${countryNameZh(code)}`}
                  onClick={() => toggleCompareCountry(code)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") toggleCompareCountry(code);
                  }}
                >
                  ✕
                </span>
              )}
            </span>
          ))}
          <div className="pv-add-country" ref={addRef}>
            <button
              className="pv-add-btn"
              onClick={() => setAddOpen((v) => !v)}
              disabled={available.length === 0}
              aria-haspopup="true"
              aria-expanded={addOpen}
            >
              + 添加国家
            </button>
            {addOpen && (
              <div className="pv-add-pop" role="menu">
                {available.map((c) => (
                  <button
                    key={c.code}
                    role="menuitem"
                    onClick={() => {
                      toggleCompareCountry(c.code);
                      setAddOpen(false);
                    }}
                  >
                    {c.nameZh}
                  </button>
                ))}
                {available.length === 0 && <div className="pv-add-empty">已达 4 国上限</div>}
              </div>
            )}
          </div>
        </div>

        <div className="pv-compare-tools">
          <div className="pv-metric-switch" role="group" aria-label="选择对比指标">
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
                        className={compareMetric === i.id ? "active" : ""}
                        onClick={() => setCompareMetric(i.id)}
                        aria-pressed={compareMetric === i.id}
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
            <button
              className={compareYearRange.start === 2000 && compareYearRange.end === 2023 ? "active" : ""}
              onClick={() => applyCompareYearPreset("all")}
            >
              全部
            </button>
            <button
              className={compareYearRange.start === 2004 ? "active" : ""}
              onClick={() => applyCompareYearPreset("20y")}
            >
              近 20 年
            </button>
            <button
              className={compareYearRange.start === 2014 ? "active" : ""}
              onClick={() => applyCompareYearPreset("10y")}
            >
              近 10 年
            </button>
            <label className="pv-event-toggle">
              <input type="checkbox" checked={compareShowEvents} onChange={toggleCompareEvents} /> 历史背景
            </label>
          </div>

          <button className="pv-evidence-btn" onClick={() => openDrawer(compareMetric, compareCountries[0])}>
            查看数据证据
          </button>
        </div>
      </section>

      <section className="pv-chart-section">
        <div className="pv-compare-title">
          <h2>{ind?.nameZh} · 跨国对比</h2>
        </div>
        <TrajectoryChart
          series={series}
          unit={ind?.unit ?? ""}
          format={ind?.format ?? "number"}
          events={events}
        />
        {compareShowEvents && (
          <p className="pv-footnote">历史背景标记为示意性时间上下文（演示数据），不构成因果结论。</p>
        )}
      </section>
    </div>
  );
}
