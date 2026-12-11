import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import net from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, describe, expect, it, vi } from "vitest";

import {
  LOCKFILE_MARGIN_MS,
  SUPABASE_SETTINGS,
  afterFailedInstall,
  commandFor,
  loadEnv,
  missingSettings,
  missingSettingsMessage,
  needsInstall,
  nodeProblem,
  stopIfTaken,
  testSignInEnv,
  uvProblem,
  withoutSupabase,
} from "./setup.mjs";

describe("nodeProblem", () => {
  it("accepts Node 24 and later", () => {
    expect(nodeProblem("24.0.0")).toBeNull();
    expect(nodeProblem("26.13.0")).toBeNull();
    expect(nodeProblem("v26.13.0")).toBeNull();
  });

  it("explains an older Node and where to get a new one", () => {
    const message = nodeProblem("22.11.0");
    expect(message).toContain("Node 24 or later");
    expect(message).toContain("22.11.0");
    expect(message).toContain("https://nodejs.org");
  });
});

describe("uvProblem", () => {
  it("is happy when uv is there", () => {
    expect(uvProblem(true)).toBeNull();
  });

  it("says uv is missing and how to get it", () => {
    const message = uvProblem(false);
    expect(message).toContain("needs uv");
    expect(message).toContain("https://docs.astral.sh/uv");
  });
});

describe("needsInstall", () => {
  const base = { hasNodeModules: true, lockTime: 100_000, installedTime: 100_000 };

  it("installs when node_modules is missing", () => {
    expect(needsInstall({ ...base, hasNodeModules: false })).toBe(true);
  });

  it("installs when the hidden lockfile is missing", () => {
    expect(needsInstall({ ...base, installedTime: null })).toBe(true);
  });

  it("installs when the lockfile is more than the margin newer", () => {
    expect(needsInstall({ ...base, installedTime: base.lockTime - LOCKFILE_MARGIN_MS - 1 })).toBe(true);
  });

  it("skips on a tie", () => {
    expect(needsInstall(base)).toBe(false);
  });

  it("skips on a gap within the margin, as npm's own writes leave", () => {
    expect(needsInstall({ ...base, installedTime: base.lockTime - 0.5 })).toBe(false);
    expect(needsInstall({ ...base, installedTime: base.lockTime - LOCKFILE_MARGIN_MS })).toBe(false);
  });

  it("skips when the hidden lockfile is the newer one", () => {
    expect(needsInstall({ ...base, installedTime: base.lockTime + 5000 })).toBe(false);
  });
});

describe("afterFailedInstall", () => {
  it("warns and carries on with node_modules present", () => {
    const next = afterFailedInstall(true);
    expect(next.stop).toBe(false);
    expect(next.message).toContain("carrying on");
  });

  it("stops when there's nothing installed", () => {
    expect(afterFailedInstall(false).stop).toBe(true);
  });
});

describe("commandFor", () => {
  it("runs npm through cmd.exe on Windows", () => {
    expect(commandFor("npm", ["install"], "win32")).toEqual(["cmd.exe", ["/d", "/s", "/c", "npm", "install"]]);
  });

  it("runs commands directly elsewhere", () => {
    expect(commandFor("npm", ["install"], "darwin")).toEqual(["npm", ["install"]]);
    expect(commandFor("uv", ["sync"], "win32")).toEqual(["uv", ["sync"]]);
  });
});

describe("loadEnv", () => {
  const folders = [];

  function envFile(text) {
    const folder = mkdtempSync(path.join(tmpdir(), "accountable-env-"));
    folders.push(folder);
    const file = path.join(folder, ".env");
    writeFileSync(file, text);
    return file;
  }

  afterEach(() => {
    vi.unstubAllEnvs();
    for (const folder of folders.splice(0)) rmSync(folder, { recursive: true, force: true });
  });

  it("reads the settings into the environment", () => {
    vi.stubEnv("ACCOUNTABLE_TEST_SIGN_IN", "");
    vi.stubEnv("SUPABASE_URL", undefined);
    expect(loadEnv(envFile("SUPABASE_URL=https://example.supabase.co\n"))).toBe(true);
    expect(process.env.SUPABASE_URL).toBe("https://example.supabase.co");
  });

  it("lets a setting already in the environment win", () => {
    vi.stubEnv("ACCOUNTABLE_TEST_SIGN_IN", "");
    vi.stubEnv("SUPABASE_URL", "https://already.example");
    loadEnv(envFile("SUPABASE_URL=https://example.supabase.co\n"));
    expect(process.env.SUPABASE_URL).toBe("https://already.example");
  });

  it("does nothing without a file", () => {
    vi.stubEnv("ACCOUNTABLE_TEST_SIGN_IN", "");
    expect(loadEnv(path.join(tmpdir(), "no-such-folder", ".env"))).toBe(false);
  });

  it("never reads it while the test sign-in is on", () => {
    vi.stubEnv("ACCOUNTABLE_TEST_SIGN_IN", "1");
    vi.stubEnv("SUPABASE_URL", undefined);
    expect(loadEnv(envFile("SUPABASE_URL=https://example.supabase.co\n"))).toBe(false);
    expect(process.env.SUPABASE_URL).toBeUndefined();
  });
});

describe("withoutSupabase", () => {
  it("takes out the three settings and leaves the rest", () => {
    const env = {
      PATH: "/bin",
      DATABASE_URL: "postgresql://x",
      SUPABASE_URL: "https://x",
      SUPABASE_PUBLISHABLE_KEY: "k",
    };
    expect(withoutSupabase(env)).toEqual({ PATH: "/bin" });
    expect(env.DATABASE_URL).toBe("postgresql://x");
  });
});

describe("missingSettings", () => {
  it("names each missing or blank setting", () => {
    expect(missingSettings({ DATABASE_URL: "postgresql://x", SUPABASE_URL: "  " })).toEqual([
      "SUPABASE_URL",
      "SUPABASE_PUBLISHABLE_KEY",
    ]);
  });

  it("is empty when all three are there", () => {
    expect(missingSettings(Object.fromEntries(SUPABASE_SETTINGS.map((name) => [name, "set"])))).toEqual([]);
  });

  it("says what's missing, where to find it and how to try Accountable without it", () => {
    const message = missingSettingsMessage(["SUPABASE_URL", "SUPABASE_PUBLISHABLE_KEY"]);
    expect(message).toContain(".env is missing SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY.");
    expect(message).toContain("docs/STATUS.md");
    expect(message).toContain("npm run dev:local");
  });
});

describe("testSignInEnv", () => {
  it("points at the stand-in on the backend's own port, never at Supabase", () => {
    const env = testSignInEnv(
      {
        PATH: "/bin",
        DATABASE_URL: "postgresql://x",
        SUPABASE_URL: "https://real.example",
        SUPABASE_PUBLISHABLE_KEY: "k",
      },
      8123,
    );
    expect(env).toEqual({
      PATH: "/bin",
      ACCOUNTABLE_TEST_SIGN_IN: "1",
      SUPABASE_URL: "http://127.0.0.1:8123/test-auth",
      SUPABASE_PUBLISHABLE_KEY: "test-sign-in",
    });
  });
});

/** Holds a free port on one address, as another app would. */
async function holdPort(host) {
  const server = net.createServer();
  await new Promise((resolve) => server.listen(0, host, resolve));
  return { port: server.address().port, release: () => new Promise((resolve) => server.close(resolve)) };
}

describe("stopIfTaken", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  function watchStop() {
    const exit = vi.spyOn(process, "exit").mockImplementation(() => undefined);
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    return { exit, error };
  }

  it("carries on when the port is free", async () => {
    const held = await holdPort("127.0.0.1");
    await held.release();
    const { exit } = watchStop();
    await stopIfTaken(held.port);
    expect(exit).not.toHaveBeenCalled();
  });

  it("stops with a plain message when another app holds the port", async () => {
    const held = await holdPort("127.0.0.1");
    const { exit, error } = watchStop();
    await stopIfTaken(held.port);
    await held.release();
    expect(error).toHaveBeenCalledWith(`Port ${held.port} is in use. Is Accountable already running?`);
    expect(exit).toHaveBeenCalledWith(1);
  });

  it("stops when the port is taken only on the other local address", async () => {
    const held = await holdPort("::1");
    const { exit } = watchStop();
    await stopIfTaken(held.port);
    await held.release();
    expect(exit).toHaveBeenCalledWith(1);
  });
});
