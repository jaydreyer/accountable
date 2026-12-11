import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

const webPort = Number(process.env.ACCOUNTABLE_WEB_PORT ?? 5173);
const apiPort = Number(process.env.ACCOUNTABLE_API_PORT ?? 8765);
// The tests set their own cache so they can't disturb a running copy.
const cacheDir = process.env.ACCOUNTABLE_VITE_CACHE ?? "node_modules/.vite";
// With the test sign-in on, the browser signs in with the backend's stand-in at
// /test-auth on whatever address it opened the app at. Otherwise it uses Supabase.
// The publishable key is meant to be public. DATABASE_URL never reaches the browser.
const testSignIn = Boolean(process.env.ACCOUNTABLE_TEST_SIGN_IN);
const supabaseUrl = testSignIn ? "/test-auth" : (process.env.SUPABASE_URL ?? "");
const supabaseKey = process.env.SUPABASE_PUBLISHABLE_KEY ?? "";
const onCi = !["", "0", "false"].includes((process.env.CI ?? "").toLowerCase());

export default defineConfig({
  plugins: [react(), tailwindcss()],
  cacheDir,
  define: {
    "import.meta.env.SUPABASE_URL": JSON.stringify(supabaseUrl),
    "import.meta.env.SUPABASE_PUBLISHABLE_KEY": JSON.stringify(supabaseKey),
  },
  server: {
    host: "127.0.0.1",
    port: webPort,
    strictPort: true,
    // This is the address the browser uses, so it guards the customer data. By
    // default, pages on other local ports can call /api through it, and it serves
    // the whole repo, database included.
    cors: false,
    fs: { allow: [".", "../node_modules", cacheDir] },
    proxy: { "/api": `http://127.0.0.1:${apiPort}`, "/test-auth": `http://127.0.0.1:${apiPort}` },
  },
  // Listed up front, or Vite finds them during a first visit and reloads the page.
  optimizeDeps: {
    include: [
      "react",
      "react-dom",
      "react-dom/client",
      "react-router",
      "react-router/dom",
      "@tanstack/react-query",
      "@tanstack/react-table",
      "recharts",
      "@dnd-kit/core",
      "radix-ui",
      "cmdk",
      "react-hook-form",
      "@hookform/resolvers/zod",
      "zod",
      "date-fns",
      "sonner",
      "lucide-react",
      "@supabase/supabase-js",
    ],
  },
  test: {
    environment: "jsdom",
    include: ["src/**/*.test.{ts,tsx}", "../scripts/*.test.mjs"],
    setupFiles: ["src/test-setup.ts"],
    restoreMocks: true,
    // Every test must take under a second here. CI runs on a machine 6 to 10 times
    // slower, so there the limit is 5 seconds. GitHub sets CI.
    testTimeout: onCi ? 5000 : 1000,
    // A leftover .only would skip the rest of its file and still pass.
    allowOnly: false,
    coverage: {
      provider: "v8",
      include: ["src/**/*.{ts,tsx}"],
      exclude: [
        "src/**/*.test.{ts,tsx}",
        "src/test-setup.ts",
        "src/test-utils.tsx",
        "src/test-session.ts",
        "src/env.d.ts",
      ],
      reporter: [["text", { skipFull: true }]],
      thresholds: { lines: 80, statements: 80, functions: 80, branches: 80 },
    },
  },
});
