/**
 * ProductShell —— 产品层顶层外壳（Frontend Product Preview V1）。
 *
 * 两个一级模式：
 *  - Overview（默认）：普通用户 10 秒看懂一个国家几十年变化。
 *  - Compare：最多 4 国真实数据对比。
 *  - Research Lab：旧 dashboard（provenance / source / revision / experiments / legacy composite / Pilot），
 *    默认不占据产品视图，但功能全部保留、可访问。
 *
 * 产品层永远只读真实数据；Research Lab 才挂载可能含 Simulation 的旧能力。
 */

import { useProductStore, type ProductView } from "./store";
import { Overview } from "./Overview";
import { CompareView } from "./CompareView";
import { ProvenanceDrawer } from "./ProvenanceDrawer";
import { ThemeToggle } from "./ThemeToggle";
import { lazy, Suspense } from "react";

const Dashboard = lazy(() => import("../Dashboard"));

const NAV: { id: ProductView; label: string; hint: string }[] = [
  { id: "overview", label: "概览", hint: "国家发展图谱" },
  { id: "compare", label: "对比", hint: "跨国真实数据" },
  { id: "research", label: "研究实验室", hint: "数据证据 / 实验" },
];

export function ProductShell() {
  const view = useProductStore((s) => s.view);
  const setView = useProductStore((s) => s.setView);
  const mobileNavOpen = useProductStore((s) => s.mobileNavOpen);
  const setMobileNav = useProductStore((s) => s.setMobileNav);

  return (
    <div className="pv-shell">
      <header className="pv-topnav">
        <div className="pv-brand">
          <span className="pv-brand-main">国家发展图谱</span>
          <span className="pv-brand-sub">National Development Atlas · 观察国家长期发展的真实轨迹</span>
        </div>

        <nav className="pv-nav" aria-label="主导航">
          {NAV.map((n) => (
            <button
              key={n.id}
              className={view === n.id ? "active" : ""}
              onClick={() => setView(n.id)}
              aria-current={view === n.id ? "page" : undefined}
              title={n.hint}
            >
              {n.label}
            </button>
          ))}
        </nav>

        <div className="pv-topnav-right">
          <span className="pv-pill-real" title="默认产品视图使用 World Bank WDI 真实抓取数据">
            真实数据 · World Bank WDI
          </span>
          <ThemeToggle />
          <button
            className="pv-burger"
            aria-label="打开导航"
            aria-expanded={mobileNavOpen}
            onClick={() => setMobileNav(!mobileNavOpen)}
          >
            ☰
          </button>
        </div>
      </header>

      {mobileNavOpen && (
        <div className="pv-mobilenav">
          {NAV.map((n) => (
            <button key={n.id} className={view === n.id ? "active" : ""} onClick={() => setView(n.id)}>
              {n.label}
              <span className="pv-mobilenav-hint">{n.hint}</span>
            </button>
          ))}
        </div>
      )}

      <main className="pv-body">
        {view === "overview" && <Overview />}
        {view === "compare" && <CompareView />}
        {view === "research" && (
          <div className="pv-research">
            <Suspense
              fallback={
                <div className="pv-chart-empty" style={{ padding: 40 }}>
                  正在加载研究实验室…
                </div>
              }
            >
              <Dashboard />
            </Suspense>
          </div>
        )}
      </main>

      <ProvenanceDrawer />
    </div>
  );
}
