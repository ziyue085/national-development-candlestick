/// <reference types="vitest/config" />
import { defineConfig } from "vitest/config";
import { fileURLToPath, URL } from "node:url";

// Frontend Product Polish V1 专项测试配置。
// 仅覆盖 tests/frontend-ui（主题系统 + 对比工具栏逻辑等），
// 采用 node 环境 + 极简 DOM 桩（见 theme.test.ts），不依赖 jsdom，
// 不改动既有 test:safe 套件。
export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  test: {
    include: ["tests/frontend-ui/**/*.test.ts"],
    environment: "node",
    testTimeout: 30_000,
  },
});
