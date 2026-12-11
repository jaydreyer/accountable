// npm start: builds the frontend, then runs the app the way Render does, as one
// FastAPI server for the built frontend and the API, on the Supabase project in .env.

import path from "node:path";

import {
  ROOT,
  loadEnv,
  missingSettings,
  missingSettingsMessage,
  runSync,
  setup,
  start,
  stopIfTaken,
} from "./setup.mjs";

const PORT = 8765;

setup();
loadEnv();
const missing = missingSettings(process.env);
if (missing.length > 0) {
  console.error(missingSettingsMessage(missing).replace("npm run dev:local", "npm run dev:local, which doesn't build"));
  process.exit(1);
}
// Before the build, so a second copy stops at once rather than after building.
await stopIfTaken(PORT);

console.log("Building the frontend.");
const vite = path.join(ROOT, "node_modules", "vite", "bin", "vite.js");
if (runSync(process.execPath, [vite, "build", "frontend", "--logLevel", "warn"]).status !== 0) {
  console.error("Couldn't build the frontend.");
  process.exit(1);
}

console.log(`Accountable is starting at http://localhost:${PORT}. Press Ctrl+C to stop.`);
const server = start("uv", [
  "run",
  "--no-sync",
  "uvicorn",
  "accountable.main:app",
  "--host",
  "127.0.0.1",
  "--port",
  String(PORT),
]);
server.on("exit", (code) => process.exit(code ?? 0));
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => server.kill(signal));
}
