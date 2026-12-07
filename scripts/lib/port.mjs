// X1: tell apart a free port, Accountable already running, and something else using the port.
import net from "node:net";

export function configuredPort(env = process.env) {
  const value = Number.parseInt(env.ACCOUNTABLE_PORT ?? "", 10);
  return Number.isInteger(value) && value > 0 && value < 65536 ? value : 8000;
}

function isListening(port, host = "127.0.0.1") {
  return new Promise((resolve) => {
    const socket = net.connect({ port, host });
    socket.setTimeout(1000);
    socket.once("connect", () => {
      socket.destroy();
      resolve(true);
    });
    socket.once("timeout", () => {
      socket.destroy();
      resolve(true);
    });
    socket.once("error", () => resolve(false));
  });
}

/** True when GET /api/v1/stages answers the way Accountable does. */
export async function isAccountable(port, fetchImpl = fetch) {
  try {
    const response = await fetchImpl(`http://127.0.0.1:${port}/api/v1/stages`, { signal: AbortSignal.timeout(2000) });
    if (!response.ok) return false;
    const body = await response.json();
    return Array.isArray(body?.data) && body.data.some((stage) => stage?.id === "negotiation");
  } catch {
    return false;
  }
}

/** "free", "accountable" or "in_use". */
export async function portStatus(port, fetchImpl = fetch) {
  if (!(await isListening(port))) return "free";
  return (await isAccountable(port, fetchImpl)) ? "accountable" : "in_use";
}

export async function waitForAccountable(port, { timeoutMs = 60_000, fetchImpl = fetch } = {}) {
  const until = Date.now() + timeoutMs;
  while (Date.now() < until) {
    if (await isAccountable(port, fetchImpl)) return true;
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
  return false;
}

export function inUseMessage(port) {
  return (
    `Something else is already using port ${port}, so Accountable can't start there.\n` +
    `Close the other program, or start Accountable on another port, for example:\n` +
    `  ACCOUNTABLE_PORT=8001 npm start        (Mac and Linux)\n` +
    `  set ACCOUNTABLE_PORT=8001 && npm start  (Windows)`
  );
}
