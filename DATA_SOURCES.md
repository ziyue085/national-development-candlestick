# Data Sources

This document describes **exactly** what data ships in this repository and where it comes from. It is written to be honest and auditable — no claim here exceeds what the bundled files contain.

## Summary

| Item | Value |
|------|-------|
| Countries | China (CHN), United States (USA), Japan (JPN), India (IND) |
| Period | 2000–2023 |
| Primary indicators | 6 (see below) |
| Primary data source | World Bank, World Development Indicators (WDI) |
| Data license | Creative Commons Attribution 4.0 (CC BY 4.0) |
| Restricted sources included? | **None** (FRED / IMF / OECD data values are NOT shipped) |

## Included data (all World Bank WDI, CC BY 4.0)

The product dataset lives in `src/data/real/realDataset.json`. Every indicator record in it carries `sourceId: "WORLD_BANK_WDI"` and `license: "CC BY 4.0"`.

### Six primary indicators

| Indicator | WDI series code | Description |
|-----------|-----------------|-------------|
| Real GDP growth | `NY.GDP.MKTP.KD.ZG` | Annual % change, constant prices |
| Real GDP per capita | `NY.GDP.PCAP.KD` | Constant 2015 US$, per person |
| Industry value added (% of GDP) | `NV.IND.TOTL.ZS` | |
| Total fertility rate | `SP.DYN.TFRT.IN` | Births per woman |
| Life expectancy at birth | `SP.DYN.LE00.IN` | Years |
| Infant mortality rate | `SP.DYN.IMRT.IN` | Deaths per 1,000 live births |

### Additional WDI-derived display layers

- **Joint-state track** (`src/data/publicResearch/jointState.json`): WDI GDP growth (`NY.GDP.MKTP.KD.ZG`) combined with labor productivity (`SL.GDP.PCAP.EM.KD`). WDI-derived.
- **Capital-formation track** (`src/data/publicResearch/capitalFormation/*.json`): Gross Fixed Capital Formation (`NE.GDI.FTOT.ZS`). WDI-derived.

These layers are presentation/analysis overlays; they are also World Bank WDI data under CC BY 4.0.

## What is explicitly NOT included

- **No FRED data.** The internal source registry lists FRED as a candidate source with `authentication: "apiKey"` and `weaknesses: ["需 apiKey", "再分发受限"]` (requires API key, redistribution restricted). It is recorded as **excluded**; no FRED values are in the shipped dataset.
- **No IMF data.** Same status — catalogued as considered-but-excluded; no IMF values shipped.
- **No OECD / ILO / other restricted data.** Not shipped.
- **No private research data.** Nothing from the private research repository's `data/phase*` or `reports/*` trees is copied into this public repository.
- **No global / "national strength" ranking or scoring.** The product shows trajectories for exploration only. It does not compute or imply country rankings, composite scores, or investment/policy advice.

## License & attribution

- World Bank WDI is licensed under **CC BY 4.0**. Attribution is provided in [NOTICE](./NOTICE).
- When you redistribute or build upon this product, retain the WDI attribution and the CC BY 4.0 license terms.

## Reproducibility note

The bundled `realDataset.json` is a fixed pilot snapshot (`vintage: 2026-07-11`, `datasetMode: "realPilot"`). It is committed as a static fixture so the public build is fully reproducible without network access. The optional data-refresh tooling that originally fetched from the World Bank API lives in the separate private research repository and is intentionally not part of this public repository.
