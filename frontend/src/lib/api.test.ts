import { QueryClient, onlineManager } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";

import { queryDefaults } from "../App";
import { TEST_TOKEN, fakeAuth, signOutForTest } from "../test-session";
import { ApiError, CONNECTION_MESSAGE, SIGNED_OUT_MESSAGE, api, isConnectionLost, onReconnect } from "./api";
import { CANT_REACH_SIGN_IN } from "./session";

function reply(status: number, body?: unknown, contentType = "application/json") {
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { "content-type": contentType },
  });
}

async function failure(path = "/deals/1"): Promise<ApiError> {
  try {
    await api(path);
  } catch (error) {
    return error as ApiError;
  }
  throw new Error("Expected the request to fail");
}

/** Sends a request whose reply waits until the test gives it. */
async function sentAndWaiting() {
  let give: (value: Response) => void = () => {};
  let sent = false;
  vi.stubGlobal("fetch", () => {
    sent = true;
    return new Promise<Response>((resolve) => (give = resolve));
  });
  const request = api("/deals");
  await vi.waitFor(() => expect(sent).toBe(true));
  return { request, give: (value: Response) => give(value) };
}

async function failureOf(request: Promise<unknown>): Promise<ApiError> {
  try {
    await request;
  } catch (error) {
    return error as ApiError;
  }
  throw new Error("Expected the request to fail");
}

afterEach(async () => {
  vi.stubGlobal("fetch", async () => reply(200, {}));
  await api("/meta");
  vi.unstubAllGlobals();
  onlineManager.setOnline(true);
});

describe("api", () => {
  it("returns the reply's JSON", async () => {
    vi.stubGlobal("fetch", async () => reply(200, { name: "Acme" }));
    await expect(api("/organizations/1")).resolves.toEqual({ name: "Acme" });
  });

  it("sends bodies as JSON", async () => {
    const fetchMock = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(async () => reply(200, {}));
    vi.stubGlobal("fetch", fetchMock);
    await api("/organizations", { method: "POST", body: { name: "Acme" } });
    const init = fetchMock.mock.calls[0][1];
    expect(init.headers).toEqual({ "Content-Type": "application/json", Authorization: `Bearer ${TEST_TOKEN}` });
    expect(init.body).toBe('{"name":"Acme"}');
  });

  it("sends the access token with every request", async () => {
    const fetchMock = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(async () => reply(200, {}));
    vi.stubGlobal("fetch", fetchMock);
    await api("/meta");
    await api("/deals/1", { method: "DELETE" });
    for (const [, init] of fetchMock.mock.calls) {
      expect(init.headers).toEqual({ Authorization: `Bearer ${TEST_TOKEN}` });
    }
  });

  it("signs this browser out when the backend refuses the token", async () => {
    vi.stubGlobal("fetch", async () => reply(401, { detail: "Sign in first." }));
    const error = await failure();
    expect(error.message).toBe("Sign in first.");
    expect(fakeAuth.signOuts).toEqual([{ scope: "local" }]);
    expect(fakeAuth.session).toBeNull();
  });

  it("lets a refusal that arrives after someone else signs in leave their session alone", async () => {
    const answer = await sentAndWaiting();
    const pending = failureOf(answer.request);

    signOutForTest();
    fakeAuth.session = { access_token: "the-next-persons-token" };
    fakeAuth.emit("SIGNED_IN");
    answer.give(reply(401, { detail: "Sign in first." }));

    expect((await pending).message).toBe(SIGNED_OUT_MESSAGE);
    expect(fakeAuth.signOuts).toEqual([]);
    expect(fakeAuth.session).toEqual({ access_token: "the-next-persons-token" });
  });

  it("keeps a reply meant for an earlier session from the next one", async () => {
    const answer = await sentAndWaiting();
    const pending = failureOf(answer.request);

    signOutForTest();
    fakeAuth.session = { access_token: "the-next-persons-token" };
    fakeAuth.emit("SIGNED_IN");
    answer.give(reply(200, [{ id: 7, name: "Annual support" }]));

    expect((await pending).message).toBe(SIGNED_OUT_MESSAGE);
  });

  it("keeps the session when renewing it fails for now, and says so without sending", async () => {
    fakeAuth.sessionError = new Error("Failed to fetch");
    const fetchMock = vi.fn(async () => reply(401, { detail: "Sign in first." }));
    vi.stubGlobal("fetch", fetchMock);

    const error = await failure();

    expect(error.message).toBe(CANT_REACH_SIGN_IN);
    expect(error.kind).toBe("server");
    expect(fetchMock).not.toHaveBeenCalled();
    expect(fakeAuth.signOuts).toEqual([]);
    expect(fakeAuth.session).toEqual({ access_token: TEST_TOKEN });
    fakeAuth.sessionError = null;
  });

  it("sends no token once signed out", async () => {
    fakeAuth.session = null;
    const fetchMock = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(async () => reply(200, {}));
    vi.stubGlobal("fetch", fetchMock);
    await api("/meta");
    expect(fetchMock.mock.calls[0][1].headers).toEqual({});
  });

  it("says to check the internet connection and that Accountable is running", () => {
    expect(CONNECTION_MESSAGE).toBe(
      "Can't reach Accountable. Check your internet connection, and that it's still running.",
    );
  });

  it("turns a 422 into messages per field", async () => {
    vi.stubGlobal("fetch", async () => reply(422, { detail: "Check the form.", fields: { name: "Enter a name" } }));
    const error = await failure();
    expect(error.kind).toBe("fields");
    expect(error.fields).toEqual({ name: "Enter a name" });
  });

  it("turns a 404 into a missing record", async () => {
    vi.stubGlobal("fetch", async () => reply(404, { detail: "Deal not found" }));
    expect((await failure()).kind).toBe("missing");
  });

  it("turns no reply into the connection-lost state", async () => {
    vi.stubGlobal("fetch", async () => {
      throw new TypeError("Failed to fetch");
    });
    const error = await failure();
    expect(error.kind).toBe("connection");
    expect(error.message).toBe(CONNECTION_MESSAGE);
    expect(isConnectionLost()).toBe(true);
  });

  it("treats the dev server's empty 500 as a lost connection", async () => {
    vi.stubGlobal("fetch", async () => new Response("", { status: 500, headers: { "content-type": "text/plain" } }));
    expect((await failure()).kind).toBe("connection");
    expect(isConnectionLost()).toBe(true);
  });

  it("treats the backend's own 500 as a server error", async () => {
    vi.stubGlobal("fetch", async () => reply(500, { detail: "Something went wrong." }));
    expect((await failure()).kind).toBe("server");
    expect(isConnectionLost()).toBe(false);
  });

  it("clears the connection-lost state when a reply arrives", async () => {
    vi.stubGlobal("fetch", async () => {
      throw new TypeError("Failed to fetch");
    });
    await failure();
    vi.stubGlobal("fetch", async () => reply(200, {}));
    await api("/meta");
    expect(isConnectionLost()).toBe(false);
  });

  it("says once when the connection comes back, whichever reply shows it", async () => {
    const back = vi.fn();
    const stop = onReconnect(back);
    vi.stubGlobal("fetch", async () => {
      throw new TypeError("Failed to fetch");
    });
    await failure();
    expect(back).not.toHaveBeenCalled();

    vi.stubGlobal("fetch", async () => reply(200, {}));
    await api("/deals");
    await api("/contacts");
    expect(back).toHaveBeenCalledOnce();
    stop();
  });
});

describe("after the browser reports offline", () => {
  it("still runs reads", async () => {
    onlineManager.setOnline(false);
    vi.stubGlobal("fetch", async () => reply(200, { ok: true }));
    const client = new QueryClient({ defaultOptions: queryDefaults });
    const data = await client.fetchQuery({ queryKey: ["test"], queryFn: () => api("/meta") });
    expect(data).toEqual({ ok: true });
  });

  it("still runs saves", async () => {
    onlineManager.setOnline(false);
    vi.stubGlobal("fetch", async () => reply(200, { saved: true }));
    const client = new QueryClient({ defaultOptions: queryDefaults });
    const mutation = client.getMutationCache().build(client, {
      mutationFn: () => api("/deals/1", { method: "PATCH", body: {} }),
    });
    await expect(mutation.execute(undefined)).resolves.toEqual({ saved: true });
  });
});
