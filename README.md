# National Development Candlestick

Interactive, multi-country development-analysis prototype built on **real World Bank WDI data** (4-country pilot).

> 中文文档： [README.zh-CN.md](./README.zh-CN.md)

## What it is

A small web app for *observing* long-run national development trajectories — **not** for ranking, scoring, or advising.

- **Overview** — a candlestick-style view of one country's development trajectory across several indicators.
- **Compare** — place multiple countries side by side.
- **Research Lab** — WDI-based trend / momentum / four-country views, plus a transparent methodology panel.

The product deliberately **does not rank countries, compute a "national strength" score, or offer investment / policy advice.** It is a presentation and exploration tool.

## Data

All shipped data comes from the **World Bank, World Development Indicators (WDI)**, licensed **CC BY 4.0**.

- **Countries:** China (CHN), United States (USA), Japan (JPN), India (IND)
- **Period:** 2000–2023
- **Six indicators:**
  - Real GDP growth (`NY.GDP.MKTP.KD.ZG`)
  - Real GDP per capita (`NY.GDP.PCAP.KD`)
  - Industry value added, % of GDP (`NV.IND.TOTL.ZS`)
  - Total fertility rate (`SP.DYN.TFRT.IN`)
  - Life expectancy at birth (`SP.DYN.LE00.IN`)
  - Infant mortality rate (`SP.DYN.IMRT.IN`)
- Additional display layers (joint-state; capital formation / GFCF `NE.GDI.FTOT.ZS`) are also WDI-derived.

Full details and licensing: [DATA_SOURCES.md](./DATA_SOURCES.md). Attribution: [NOTICE](./NOTICE).

**No data from FRED / IMF / OECD** (redistribution-restricted sources) is included.

## Tech stack

Vite 5 · React 18 · TypeScript · ECharts 5 · Zustand 4 · Vitest · Playwright.

## Getting started

```bash
npm ci
npm run dev       # local dev server at http://localhost:5173
npm run build     # tsc -b && vite build  -> dist/
npm test          # run unit + integration tests (Vitest)
npm run test:safe # run the safe test suite
npm run preview   # serve the production build locally
```

Requires **Node.js 18+**.

## Project structure (abridged)

- `src/` — application source (product UI + WDI data fixtures)
- `src/data/real/` — WDI-derived product dataset and source registry
- `src/data/publicResearch/` — WDI-derived joint-state & capital-formation fixtures
- `tests/frontend-ui/`, `tests/integration/` — product tests

## License

- **Code:** [MIT](./LICENSE)
- **Data:** World Bank WDI, CC BY 4.0 — see [NOTICE](./NOTICE)

## Disclaimer

For education and exploration only. Not financial, investment, or policy advice. The figures are a 4-country pilot and do not represent a complete or definitive assessment of any country.
