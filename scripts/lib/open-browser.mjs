// X1: open the app in the default browser; print the address if that fails.
import { spawn } from "node:child_process";

export function browserCommand(url, platform = process.platform) {
  if (platform === "darwin") return { command: "open", args: [url] };
  if (platform === "win32") return { command: "cmd", args: ["/c", "start", '""', url] };
  return { command: "xdg-open", args: [url] };
}

export function openBrowser(url, { platform = process.platform, spawnImpl = spawn, log = console.log } = {}) {
  const fallback = () => log(`Open ${url} in your browser.`);
  if (process.env.ACCOUNTABLE_NO_BROWSER === "1") return Promise.resolve(false);
  const { command, args } = browserCommand(url, platform);
  return new Promise((resolve) => {
    let child;
    try {
      child = spawnImpl(command, args, { stdio: "ignore", windowsVerbatimArguments: platform === "win32" });
    } catch {
      fallback();
      resolve(false);
      return;
    }
    child.once("error", () => {
      fallback();
      resolve(false);
    });
    child.once("exit", (code) => {
      if (code === 0) {
        resolve(true);
      } else {
        fallback();
        resolve(false);
      }
    });
  });
}
