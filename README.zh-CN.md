# 国家发展 K 线图（National Development Candlestick）

基于 **World Bank WDI 真实数据**（4 国试点）构建的交互式多国发展分析原型。

> English documentation: [README.md](./README.md)

## 这是什么

一个用于**观察**国家长期发展轨迹的小型 Web 应用——**不是**用于排名、评分或给出建议。

- **概览（Overview）：** 以 K 线风格展示单个国家跨多项指标的发展轨迹。
- **对比（Compare）：** 将多个国家并列比较。
- **研究实验室（Research Lab）：** 基于 WDI 的趋势 / 动量 / 四国视图，以及透明的 methodology 面板。

产品刻意**不对国家排名、不计算「国家实力」得分、不提供投资 / 政策建议**，仅作为呈现与探索工具。

## 数据

所有内置数据均来自 **World Bank 世界发展指标（WDI）**，许可证为 **CC BY 4.0**。

- **国家：** 中国（CHN）、美国（USA）、日本（JPN）、印度（IND）
- **区间：** 2000–2023
- **六项指标：**
  - 实际 GDP 增长率（`NY.GDP.MKTP.KD.ZG`）
  - 人均实际 GDP（`NY.GDP.PCAP.KD`）
  - 工业增加值占 GDP 比重（`NV.IND.TOTL.ZS`）
  - 总和生育率（`SP.DYN.TFRT.IN`）
  - 预期寿命（`SP.DYN.LE00.IN`）
  - 婴儿死亡率（`SP.DYN.IMRT.IN`）
- 额外展示层（联合状态；资本形成 / GFCF `NE.GDI.FTOT.ZS`）同样源自 WDI。

完整说明与许可证见 [DATA_SOURCES.md](./DATA_SOURCES.md)。署名见 [NOTICE](./NOTICE)。

**不包含任何** FRED / IMF / OECD（再分发受限来源）的数据。

## 技术栈

Vite 5 · React 18 · TypeScript · ECharts 5 · Zustand 4 · Vitest · Playwright。

## 快速开始

```bash
npm ci
npm run dev       # 本地开发服务器，地址 http://localhost:5173
npm run build     # tsc -b && vite build  -> dist/
npm test          # 运行单元 + 集成测试（Vitest）
npm run test:safe # 运行 safe 测试套件
npm run preview   # 本地预览生产构建
```

需要 **Node.js 18+**。

## 目录结构（简版）

- `src/` — 应用源码（产品 UI + WDI 数据 fixture）
- `src/data/real/` — 源自 WDI 的产品数据集与来源注册表
- `src/data/publicResearch/` — 源自 WDI 的联合状态与资本形成 fixture
- `tests/frontend-ui/`、`tests/integration/` — 产品测试

## 许可证

- **代码：** [MIT](./LICENSE)
- **数据：** World Bank WDI，CC BY 4.0 —— 见 [NOTICE](./NOTICE)

## 免责声明

仅用于教育与探索，不构成金融、投资或政策建议。数据为 4 国试点，不代表对任何国家的完整或决定性评估。
