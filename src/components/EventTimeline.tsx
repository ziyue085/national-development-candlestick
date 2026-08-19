import { useStore } from "../store";
import { COUNTRIES } from "../data/countries";
import { EVENTS_BY_COUNTRY } from "../data/events";
import type { EventType } from "../models/event";

const TYPE_LABEL: Record<EventType, string> = {
  economicReform: "经济改革",
  politicalReform: "政治改革",
  financialCrisis: "金融危机",
  war: "战争",
  sanction: "制裁",
  technologyBreakthrough: "科技突破",
  demographicShift: "人口变动",
  industrialization: "工业化",
  socialCrisis: "社会危机",
  naturalDisaster: "自然灾害",
  leadershipTransition: "领导更替",
  internationalAgreement: "国际协议",
  externalShock: "外部冲击",
  other: "其他",
};

const DIR_COLOR: Record<string, string> = {
  positive: "var(--up)",
  negative: "var(--down)",
  mixed: "var(--warn)",
};

export function EventTimeline() {
  const config = useStore((s) => s.config);
  const allEvents = useStore((s) => s.allEvents);

  const events = allEvents
    .filter(
      (e) =>
        config.countryCodes.includes(e.countryCode) &&
        e.year >= config.startYear &&
        e.year <= config.endYear
    )
    .slice()
    .sort((a, b) => a.year - b.year);

  return (
    <div>
      <p className="tiny faint" style={{ marginTop: 0 }}>
        事件仅用于演示交互，不代表权威历史判断；带「争议」标记者存在学术/政治分歧。
      </p>
      {events.length === 0 && <div className="empty">所选范围内无事件。</div>}
      <div className="scrollx">
        <div style={{ minWidth: 520 }}>
          {events.map((ev) => {
            const c = COUNTRIES.find((x) => x.code === ev.countryCode);
            return (
              <div
                key={ev.id}
                style={{ display: "flex", gap: 10, padding: "6px 0", borderBottom: "1px solid var(--border)" }}
              >
                <span style={{ width: 48, color: "var(--accent)" }}>{ev.year}</span>
                <span style={{ width: 80 }} className="tag">
                  {c?.name}
                </span>
                <span style={{ width: 84, color: DIR_COLOR[ev.impact.direction] }} className="tag">
                  {TYPE_LABEL[ev.type]}
                </span>
                <span style={{ flex: 1 }}>
                  <b>{ev.title}</b>
                  {ev.disputed && <span className="tag" style={{ marginLeft: 6, color: "var(--warn)" }}>争议</span>}
                  <div className="tiny faint">{ev.description}</div>
                </span>
                <span style={{ width: 80, textAlign: "right", color: DIR_COLOR[ev.impact.direction] }}>
                  {ev.impact.direction === "positive" ? "＋" : ev.impact.direction === "negative" ? "－" : "±"}
                  {ev.impact.magnitude}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
