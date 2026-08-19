/// <reference types="vitest/config" />
import { defineConfig } from "vitest/config";
import { fileURLToPath, URL } from "node:url";

// Phase 9B.1 安全测试配置（无 React 插件，避免 oxc/esbuild transform 冲突导致 vitest 收集失败）。
// 仅用于纯 TS 逻辑测试（unit + integration + phase9），不含 e2e/network。
export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  test: {
    include: ["tests/frontend-ui/**/*.test.ts", "tests/integration/**/*.test.ts"],
    environment: "node",
    testTimeout: 30_000,
  },
});
