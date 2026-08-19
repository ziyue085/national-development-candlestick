/**
 * Frontend Product Polish V1 —— 主题系统 + 对比工具栏逻辑测试（纯 node 环境）。
 *
 * theme.ts 在 init / setMode 时访问 document / window / localStorage，
 * 这里在导入前注入极简 DOM 桩，使其在 node 下可运行（不依赖 jsdom），
 * 因此不会污染既有 test:safe（node）套件。
 */

import { describe, it, expect, beforeEach } from "vitest";
import * as mod from "../../src/theme";
import { useProductStore } from "../../src/components/product/store";

interface Stub {
  prefersLight: boolean;
  storage: Record<string, string>;
  attrs: Record<string, string>;
}

let stub: Stub;

function makeStub(prefersLight: boolean): Stub {
  const storage: Record<string, string> = {};
  const attrs: Record<string, string> = {};
  const mq = {
    matches: prefersLight,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
  };
  // echarts 主题初始化可能引用全局，统一桩化
  (globalThis as unknown as { localStorage: unknown }).localStorage = {
    getItem: (k: string) => (k in storage ? storage[k] : null),
    setItem: (k: string, v: string) => {
      storage[k] = v;
    },
    removeItem: (k: string) => {
      delete storage[k];
    },
  };
  const docEl = {
    setAttribute: (k: string, v: string) => {
      attrs[k] = v;
    },
    getAttribute: (k: string) => attrs[k] ?? null,
  };
  (globalThis as unknown as { document: unknown }).document = {
    documentElement: docEl,
  };
  (globalThis as unknown as { window: unknown }).window = {
    matchMedia: () => mq,
  };
  return { prefersLight, storage, attrs };
}

beforeEach(() => {
  stub = makeStub(false);
  // 每个用例之间重置主题单例，避免相互污染
  mod.useThemeStore.setState({ mode: "system", resolved: "dark" });
});

describe("theme system (dark/light/system + persistence)", () => {
  it("默认 mode=system / resolved=dark（未 init）", () => {
    expect(mod.useThemeStore.getState().mode).toBe("system");
    expect(mod.useThemeStore.getState().resolved).toBe("dark");
  });

  it("init 无存档 + system(暗) → resolved=dark 且写 data-theme", () => {
    mod.useThemeStore.getState().init();
    expect(mod.useThemeStore.getState().mode).toBe("system");
    expect(mod.useThemeStore.getState().resolved).toBe("dark");
    expect(stub.attrs["data-theme"]).toBe("dark");
  });

  it("system 模式跟随系统：prefers light → resolved=light", () => {
    stub = makeStub(true);
    mod.useThemeStore.getState().init();
    expect(mod.useThemeStore.getState().resolved).toBe("light");
    expect(stub.attrs["data-theme"]).toBe("light");
  });

  it("setMode(light) 持久化 + 写 data-theme + resolved=light", () => {
    mod.useThemeStore.getState().setMode("light");
    expect(mod.useThemeStore.getState().mode).toBe("light");
    expect(mod.useThemeStore.getState().resolved).toBe("light");
    expect(stub.storage["ndc-theme-mode"]).toBe("light");
    expect(stub.attrs["data-theme"]).toBe("light");
  });

  it("setMode(dark) 持久化 + 写 data-theme + resolved=dark", () => {
    mod.useThemeStore.getState().setMode("dark");
    expect(mod.useThemeStore.getState().mode).toBe("dark");
    expect(mod.useThemeStore.getState().resolved).toBe("dark");
    expect(stub.storage["ndc-theme-mode"]).toBe("dark");
    expect(stub.attrs["data-theme"]).toBe("dark");
  });

  it("init 读取已持久化的显式选择（light）", () => {
    stub.storage["ndc-theme-mode"] = "light";
    mod.useThemeStore.getState().init();
    expect(mod.useThemeStore.getState().mode).toBe("light");
    expect(mod.useThemeStore.getState().resolved).toBe("light");
  });

  it("themeName 反映 resolved（light→pvLight / dark→pvDark）", () => {
    mod.useThemeStore.getState().setMode("light");
    expect(mod.themeName()).toBe("pvLight");
    mod.useThemeStore.getState().setMode("dark");
    expect(mod.themeName()).toBe("pvDark");
  });

  it("registerEchartsThemes 幂等且不抛错", () => {
    expect(() => mod.registerEchartsThemes()).not.toThrow();
    expect(() => mod.registerEchartsThemes()).not.toThrow();
  });
});

describe("compare toolbar (chip add/remove) logic", () => {
  beforeEach(() => {
    useProductStore.setState({ compareCountries: ["CHN", "USA"] });
  });

  it("添加国家直到 4 国上限，拒绝未授权国家", () => {
    const s = useProductStore.getState();
    s.toggleCompareCountry("JPN");
    s.toggleCompareCountry("IND");
    s.toggleCompareCountry("DEU"); // 未授权，应被忽略
    const cur = useProductStore.getState().compareCountries;
    expect(cur).toEqual(["CHN", "USA", "JPN", "IND"]);
    expect(cur.length).toBeLessThanOrEqual(4);
    expect(cur).not.toContain("DEU");
  });

  it("移除 chip 时保留至少 1 个国家", () => {
    useProductStore.setState({ compareCountries: ["CHN"] });
    useProductStore.getState().toggleCompareCountry("CHN"); // 试图移除最后一个
    expect(useProductStore.getState().compareCountries).toEqual(["CHN"]);
  });
});
