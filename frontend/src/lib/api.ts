import { useSyncExternalStore } from "react";

import { accessToken, CANT_REACH_SIGN_IN, sessionGeneration, SessionUnavailable, signOut } from "./session";

export type ApiErrorKind = "fields" | "missing" | "connection" | "server";

export class ApiError extends Error {
  readonly kind: ApiErrorKind;
  readonly fields: Record<string, string>;

  constructor(kind: ApiErrorKind, message: string, fields: Record<string, string> = {}) {
    super(message);
    this.name = "ApiError";
    this.kind = kind;
    this.fields = fields;
  }
}

export const CONNECTION_MESSAGE =
  "Can't reach Accountable. Check your internet connection, and that it's still running.";

let connectionLost = false;
const listeners = new Set<() => void>();
const reconnectListeners = new Set<() => void>();

function setConnectionLost(lost: boolean) {
  if (lost === connectionLost) return;
  connectionLost = lost;
  listeners.forEach((listener) => listener());
  if (!lost) reconnectListeners.forEach((listener) => listener());
}

/** Runs each time the connection comes back, whichever reply showed it. */
export function onReconnect(listener: () => void) {
  reconnectListeners.add(listener);
  return () => {
    reconnectListeners.delete(listener);
  };
}

export function isConnectionLost() {
  return connectionLost;
}

export function useConnectionLost() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => connectionLost,
  );
}

type Options = {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  body?: unknown;
  signal?: AbortSignal;
};

/** What the backend sends with an error. */
type ErrorBody = { detail?: string; fields?: Record<string, string> };

async function readErrorBody(reply: Response): Promise<ErrorBody | null> {
  try {
    return (await reply.json()) as ErrorBody | null;
  } catch {
    return null;
  }
}

function connectionError() {
  setConnectionLost(true);
  return new ApiError("connection", CONNECTION_MESSAGE);
}

async function tokenNow(): Promise<string | null> {
  try {
    return await accessToken();
  } catch (error) {
    // The session is still kept, so this is a failure to try again, not a sign-out.
    if (error instanceof SessionUnavailable) throw new ApiError("server", CANT_REACH_SIGN_IN);
    throw error;
  }
}

async function send(path: string, { method = "GET", body, signal }: Options): Promise<Response> {
  const token = await tokenNow();
  const headers: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};
  if (body !== undefined) headers["Content-Type"] = "application/json";
  try {
    return await fetch(`/api${path}`, {
      method,
      signal,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw connectionError();
  }
}

async function errorFromReply(reply: Response): Promise<ApiError> {
  const data = await readErrorBody(reply);
  if (reply.status === 404) return new ApiError("missing", data?.detail ?? "That record no longer exists.");
  if (reply.status === 422) return new ApiError("fields", data?.detail ?? "Check the form.", data?.fields ?? {});
  return new ApiError("server", data?.detail ?? "Something went wrong.");
}

/** Thrown for a reply to a session that has since signed out, so nothing it holds reaches the next one. */
export const SIGNED_OUT_MESSAGE = "Signed out before the reply came.";

export async function api<T>(path: string, options: Options = {}): Promise<T> {
  const sentIn = sessionGeneration();
  const reply = await send(path, options);
  if (sessionGeneration() !== sentIn) throw new ApiError("server", SIGNED_OUT_MESSAGE);

  // The backend answers every error in JSON. A non-JSON 5xx comes from the dev
  // server, which is still up but can't reach the backend behind it.
  const isJson = reply.headers.get("content-type")?.includes("application/json") ?? false;
  if (reply.status >= 500 && !isJson) throw connectionError();
  setConnectionLost(false);

  // The session has ended, so this browser signs out and shows the sign-in screen.
  // A reply to an earlier session was turned away above, so it can't sign out this one.
  if (reply.status === 401) {
    await signOut();
    throw new ApiError("server", "Sign in first.");
  }
  if (!reply.ok) throw await errorFromReply(reply);
  const result = (reply.status === 204 ? undefined : await reply.json()) as T;
  if (sessionGeneration() !== sentIn) throw new ApiError("server", SIGNED_OUT_MESSAGE);
  return result;
}
