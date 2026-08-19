/**
 * ProvenanceDrawer —— “查看数据证据”侧边抽屉。
 *
 * 这是项目与普通图表网站真正不同的地方：把每条观测的 source / series / vintage /
 * 快照 SHA-256 / 抓取请求 URL / observed-estimated 状态 / SeriesBreak 全部可追溯展示。
 * 默认产品视图不堆这些字段，点击才展开。
 */

import { useEffect } from "react";
import { useProductStore } from "./store";
import {
  countryNameEn,
  countryNameZh,
  getProvenance,
  PRODUCT_INDICATOR_MAP,
} from "../../data/product/realProductData";
import { STATUS_LABEL } from "./TrajectoryChart";

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="pv-prov-row">
      <span className="pv-prov-label">{label}</span>
      <span className="pv-prov-value">{children}</span>
    </div>
  );
}

function Hash({ value }: { value: string | null }) {
  if (!value) return <span className="pv-prov-muted">—</span>;
  return (
    <code className="pv-prov-hash" title={value}>
      {value.slice(0, 12)}…{value.slice(-8)}
    </code>
  );
}

export function ProvenanceDrawer() {
  const drawer = useProductStore((s) => s.drawer);
  const closeDrawer = useProductStore((s) => s.closeDrawer);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeDrawer();
    };
    if (drawer.open) window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [drawer.open, closeDrawer]);

  if (!drawer.open) return null;

  const prov = getProvenance(drawer.indicatorId, drawer.countryCode);
  const ind = PRODUCT_INDICATOR_MAP[drawer.indicatorId];

  return (
    <div className="pv-drawer-backdrop" onClick={closeDrawer} aria-hidden="true">
      <aside
        className="pv-drawer"
        role="dialog"
        aria-modal="true"
        aria-label="数据证据"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="pv-drawer-head">
          <div>
            <div className="pv-drawer-eyebrow">数据证据 · Data Evidence</div>
            <h3>
              {countryNameZh(drawer.countryCode)} · {ind?.shortZh ?? drawer.indicatorId}
            </h3>
            <div className="pv-drawer-sub">
              {prov.indicatorNameEn} · {countryNameEn(drawer.countryCode)}
            </div>
          </div>
          <button className="pv-icon-btn" onClick={closeDrawer} aria-label="关闭数据证据">
            ✕
          </button>
        </div>

        <div className="pv-drawer-body">
          <Row label="数据源">
            {prov.sourceName}
            {prov.organization ? <span className="pv-prov-muted"> · {prov.organization}</span> : null}
          </Row>
          <Row label="系列代码">
            <code className="pv-prov-code">{prov.seriesCode}</code>
          </Row>
          <Row label="单位">{ind?.unit ?? "—"}</Row>
          <Row label="Vintage">{prov.vintage}</Row>
          <Row label="观测状态">{STATUS_LABEL[prov.observationStatus]}</Row>
          <Row label="许可">{prov.license || "—"}</Row>
          <Row label="抓取时间">{prov.retrievedAt ?? "—"}</Row>
          <Row label="数据源 URL">
            {prov.url ? (
              <a href={prov.url} target="_blank" rel="noreferrer" className="pv-link">
                {prov.url}
              </a>
            ) : (
              "—"
            )}
          </Row>
          <Row label="抓取请求">
            {prov.requestUrl ? (
              <a href={prov.requestUrl} target="_blank" rel="noreferrer" className="pv-link">
                原始 WDI 请求
              </a>
            ) : (
              "—"
            )}
          </Row>
          <Row label="快照 SHA-256">
            <Hash value={prov.snapshotHash} />
          </Row>

          <div className="pv-prov-section">方法 / 口径变化提示（SeriesBreak）</div>
          {prov.breaks.length === 0 ? (
            <p className="pv-prov-muted pv-prov-note">本次真实抓取未登记该指标×国家的 SeriesBreak。</p>
          ) : (
            <ul className="pv-prov-breaks">
              {prov.breaks.map((b, i) => (
                <li key={i}>
                  <b>{b.year}</b> · {b.description}
                </li>
              ))}
            </ul>
          )}

          <div className="pv-prov-section">说明</div>
          <p className="pv-prov-note">{prov.note}</p>

          <div className="pv-prov-section">研究权威引用（只读）</div>
          <p className="pv-prov-muted pv-prov-note">
            真实观测来自 realDataset.json（realPilot）；数据源注册见 data/real/sourceRegistry.ts；
            长期基础见 Phase 17E；历史 vintage 可用性见 Phase 17J（本阶段 IMF 历史配对 vintage 不可用）。
          </p>
        </div>
      </aside>
    </div>
  );
}
