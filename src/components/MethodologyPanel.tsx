import { DIMENSIONS, REGIME_META, DEFAULT_WEIGHTS } from "../config";
import { COUNTRIES } from "../data/countries";

const LIMITATIONS: string[] = [
  "国家发展无法被一个综合指数完全概括；任何分数都是简化。",
  "指标权重包含价值判断，并非客观唯一标准。",
  "不同国家的发展路径不可机械比较。",
  "历史数据质量随年代变化（越早越稀疏）。",
  "治理与社会指标可能存在统计口径偏差。",
  "综合分数可能掩盖地区与群体差异。",
  "相关性不等于因果关系。",
  "历史事件影响可能存在滞后。",
  "国家间的制度与文化差异难以完全量化。",
  "演示数据由预设轨迹生成，只能验证交互与算法，不能验证指标体系对真实历史的解释能力（见「演示数据与方法论边界」）。",
  "本系统用于研究与展示，不构成投资、政治或政策建议。",
];

const VOLUME_FORMULA =
  "Volume = 经济波动·0.30 + 指标摆动·0.30 + 事件强度·0.40（再映射到 0–100），并区分建设性 / 破坏性 / 方向不明。";

export function MethodologyPanel() {
  return (
    <div className="scrollx">
      <div style={{ maxWidth: 980, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
        <section>
          <h3>K 线定义</h3>
          <p className="tiny">
            每根 K 线代表一个固定周期（1 / 5 / 10 年）：
            <br />• Open：周期开始综合（或所选维度）指数
            <br />• Close：周期结束指数
            <br />• High / Low：周期内最高 / 最低
            <br />• Volume：结构变化强度（非成交量）
            <br />
            颜色仅表示 Close 与 Open 的关系，不代表“好/坏”。
          </p>

          <h3>指标体系（8 个一级维度）</h3>
          <ul className="tiny" style={{ paddingLeft: 16 }}>
            {DIMENSIONS.map((d) => (
              <li key={d.id}>
                <b style={{ color: d.color }}>{d.shortName}</b>（权重 {(DEFAULT_WEIGHTS[d.id] * 100).toFixed(0)}%）：{d.description}
              </li>
            ))}
          </ul>

          <h3>标准化方法与四比较模式</h3>
          <p className="tiny">
            支持 minMax / zScore / percentile / nonlinear。
            <br />• positive：越高越好；negative：自动翻转；nonlinear：围绕最优值的钟形绝对评分（与生成器 center 解耦）。
            <br />四种比较模式各自使用<strong>独立的参考分布</strong>，不再共用同一全局分布：
          </p>
          <ul className="tiny" style={{ paddingLeft: 16 }}>
            <li><b>相对本国历史</b>：同一国家、同一指标、全历史固定区间（纵向 minMax）。0 分=本国参考区间相对低位，不代表绝对水平为零；分数不随可视范围变化；<b>不同国家不可直接比较</b>。</li>
            <li><b>同年全球同位</b>：同一年、全部可用国家的横截面百分位。年代差异与国家差异被区分。</li>
            <li><b>同区域</b>：同一年、同一区域国家；区域样本&lt;2 时<strong>回退全球同年</strong>并标注。</li>
            <li><b>同发展阶段</b>：同一年、同一发展阶段分组；样本&lt;2 时<strong>回退全球同年</strong>并标注。当前分组为演示分类。</li>
          </ul>
          <p className="tiny faint">每次标准化都记录实际使用模式、样本量与回退原因，可在详情面板「指标明细」中查看。</p>

          <h3>Volume（结构变化强度）</h3>
          <p className="tiny">
            Volume = 经济波动·0.30 + 经济标准差·0.30 + 事件强度聚合·0.40（映射到 0–100）。
            <br />事件强度拆分为：政策变革 / 制度变革 / 外部冲击 / 产业转型 / 社会动员 五类（由事件类型聚合，部分为<strong>演示映射</strong>）。
            <br />方向区分建设性 / 破坏性 / 方向不明，可在点击 K 线后的「Volume 构成」中查看。
          </p>
        </section>

        <section>
          <h3>权重体系</h3>
          <p className="tiny">
            默认专家权重可在左侧编辑、保存为方案、导入/导出。另支持等权预设。未来可扩展 PCA、熵权、历史拟合等权重。
          </p>

          <h3>数据缺失与置信度</h3>
          <p className="tiny">
            每个窗口计算数据覆盖率、估算占比与置信度（高/中高/中/中低/低）。
            低置信度 K 线用虚线边框；详情面板说明缺失维度，不给出过度确定的结论。
          </p>

          <h3>阶段识别（多指标规则）</h3>
          <ul className="tiny" style={{ paddingLeft: 16 }}>
            {Object.entries(REGIME_META).map(([k, v]) => (
              <li key={k}>
                <b>{v.label}</b>：{v.description}
              </li>
            ))}
          </ul>

          <h3>演示数据与方法论边界</h3>
          <p className="tiny">
            演示数据由<strong>预设的国家维度轨迹</strong>（start/end/shape + 冲击）经确定性生成器反推原始指标值，再经标准化/评分器聚合回维度分。
            度量 <code>观察值 − 预设值</code> 的重建误差（MAE / 最大误差，分国/分维度/分年代）用于了解<strong>生成器与评分器之间的偏差</strong>，
            目标不是把误差压到零，而是暴露偏差。
            <br />⚠ 因此该数据<strong>不能用于验证指标体系对真实历史的解释能力</strong>，只用于验证产品交互、数据流与算法实现。真实数据接入后应重新评估指标与权重。
          </p>

          <h3>数据来源（当前为模拟）</h3>
          <p className="tiny">
            原型使用确定性模拟数据，覆盖 {COUNTRIES.length} 个国家（{COUNTRIES.map((c) => c.name).join("、")}），1950–2025 年。
            数据服务层已抽象为 <code>CountryDataProvider</code> 接口，未来可替换为 World Bank / IMF / UN / OECD / OWID 等真实数据源，页面组件无需改动。
          </p>

          <h3>方法论限制</h3>
          <ol className="tiny" style={{ paddingLeft: 16 }}>
            {LIMITATIONS.map((l, i) => (
              <li key={i}>{l}</li>
            ))}
          </ol>

          <p className="tiny" style={{ color: "var(--warn)" }}>
            ⚠ 当前所有数字均为演示用模拟数据，不代表对任何国家的真实历史评价，也不预测国家未来。
          </p>
        </section>
      </div>
    </div>
  );
}
