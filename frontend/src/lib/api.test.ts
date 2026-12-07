import { afterEach, describe, expect, test } from "vitest";
import { jsonResponse, mockFetch, page } from "../test/fixtures";
import { api, ApiError, errorMessage, fetchAll } from "./api";

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

describe("fetchAll", () => {
  test("[API] follows the cursors until has_more is false", async () => {
    const calls = mockFetch((_method, path) => {
      if (path.includes("cursor=c2")) return jsonResponse(page([3]));
      if (path.includes("cursor=c1")) return jsonResponse(page([2], "c2"));
      return jsonResponse(page([1], "c1"));
    });
    expect(await fetchAll<number>("/organizations?q=north")).toEqual([1, 2, 3]);
    expect(calls.map((c) => c.path)).toEqual([
      "/organizations?q=north&limit=100",
      "/organizations?q=north&limit=100&cursor=c1",
      "/organizations?q=north&limit=100&cursor=c2",
    ]);
  });
});

describe("errors", () => {
  test("[G6] an error response becomes its message with field errors", async () => {
    mockFetch(() =>
      jsonResponse(
        {
          error: {
            code: "validation_failed",
            message: "Check the highlighted fields.",
            details: [{ field: "value.amount", issue: "Value can't be negative." }],
          },
        },
        422,
      ),
    );
    const error = await api("/deals", { method: "POST", body: {} }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    const apiError = error as ApiError;
    expect(apiError.status).toBe(422);
    expect(apiError.message).toBe("Check the highlighted fields.");
    expect(apiError.fieldErrors).toEqual({ value: "Value can't be negative." });
    expect(errorMessage(apiError)).toBe("Check the highlighted fields.");
  });

  test("[G6] a response without the error model still gives a plain message", async () => {
    mockFetch(() => new Response("oops", { status: 502 }));
    await expect(api("/stages")).rejects.toThrow("Something went wrong (502). Try again.");
  });

  test("[G6] a network failure says Accountable can't be reached", async () => {
    globalThis.fetch = (() => Promise.reject(new TypeError("Failed to fetch"))) as typeof fetch;
    await expect(api("/stages")).rejects.toThrow("Can't reach Accountable");
  });

  test("[API] 204 No Content resolves without a body", async () => {
    mockFetch(() => new Response(null, { status: 204 }));
    await expect(api("/deals/x", { method: "DELETE" })).resolves.toBeUndefined();
  });
});
