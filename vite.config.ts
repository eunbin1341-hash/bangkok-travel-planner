import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { seedDesignPlugin } from "@seed-design/vite-plugin";

// GitHub Pages: https://eunbin1341-hash.github.io/bangkok-travel-planner/
// 로컬 테스트는 Google Maps 키 리퍼러 제한에 맞춰 항상 8000번 포트로 띄운다.
export default defineConfig({
  base: "./",
  plugins: [react(), seedDesignPlugin({ colorMode: "light-only" })],
  resolve: { tsconfigPaths: true },
  server: { port: 8000, strictPort: true, host: true },
  preview: { port: 8000, strictPort: true },
});
