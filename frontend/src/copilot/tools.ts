import list from "../../../shared/copilot-tools.json";
import { ApiError, api } from "../lib/api";
import { formatDate } from "../lib/dates";
import { money } from "../lib/money";
import { capitalize } from "../lib/words";

type FilterOp = "equals" | "one_of" | "contains" | "from" | "to" | "present";

type Argument = {
  type: string;
  items?: { type: string; enum?: string[] };
  enum?: string[];
  format?: string;
  description: string;
  /** Where it goes: its route's path, or only finding the record for the card. Otherwise a change's body, or a read's query. */
  in?: string;
  /** Makes it a filter on a list reply, applied here (J24). */
  filter?: { field: string; op: string };
  /** Its name on a change's card. */
  label?: string;
  /** A route that reads the name of the record this id points to, such as /organizations/{value}. */
  names?: string;
};

export type Tool = {
  name: string;
  description: string;
  method: string;
  path: string;
  change: boolean;
  /** What a change touches, such as "deal". */
  noun?: string;
  /** The route that reads what an edit changes, for the card's old values, or "timeline" for an activity. */
  record?: string;
  arguments: Record<string, Argument>;
  required: string[];
};

/** Every tool, from shared/copilot-tools.json, which the backend also sends the model (J23). */
// TypeScript reads each tool's arguments as a type of its own. backend/tests/test_copilot.py checks the file's shape.
export const TOOLS = list as unknown as Tool[];

export type Values = Record<string, unknown>;
export type Call = { tool: Tool; values: Values };

/** A call that doesn't fit the list, which runs nothing. Its message goes to the model. */
export class Refusal extends Error {}

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** The tool a call names, with its arguments, if both fit the list. Anything else is refused (J23). */
export function checkCall(name: string, argumentsText: string): Call {
  const tool = TOOLS.find((each) => each.name === name);
  if (!tool) throw new Refusal(`There's no tool called ${name}.`);
  let parsed: unknown;
  try {
    parsed = JSON.parse(argumentsText || "{}");
  } catch {
    throw new Refusal("The arguments aren't JSON.");
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new Refusal("The arguments must be an object.");
  }
  // A model often sends null for an argument it means to leave out.
  const values = Object.fromEntries(Object.entries(parsed).filter(([, value]) => value !== null));
  for (const [key, value] of Object.entries(values)) {
    const argument = tool.arguments[key];
    if (!argument) throw new Refusal(`${name} has no argument called ${key}.`);
    const problem = problemWith(argument, value);
    if (problem) throw new Refusal(`${key} ${problem}.`);
  }
  const missing = tool.required.filter((key) => !(key in values));
  if (missing.length > 0) throw new Refusal(`${name} needs ${missing.join(", ")}.`);
  return { tool, values };
}

function problemWith(argument: Argument, value: unknown): string | undefined {
  if (argument.type === "array") {
    if (!Array.isArray(value)) return "must be a list";
    const item = argument.items ?? { type: "string" };
    return value.map((each) => problemWith({ ...item, description: "" }, each)).find(Boolean);
  }
  if (argument.type === "integer" && !Number.isInteger(value)) return "must be a whole number";
  if (argument.type === "boolean" && typeof value !== "boolean") return "must be true or false";
  if (argument.type === "string" && typeof value !== "string") return "must be text";
  if (argument.enum && !argument.enum.includes(value as string)) return `must be one of ${argument.enum.join(", ")}`;
  if (argument.format === "date" && !DATE.test(value as string)) return "must be a date, YYYY-MM-DD";
  return undefined;
}

/** The route with each {name} filled in from the call's values, or a record's id for {value}. */
function filled(path: string, values: Values) {
  return path.replace(/\{(\w+)\}/g, (_, key: string) => encodeURIComponent(String(values[key])));
}

function argumentsWhere(tool: Tool, test: (argument: Argument) => boolean, values: Values): Values {
  return Object.fromEntries(Object.entries(values).filter(([key]) => test(tool.arguments[key])));
}

const isPlain = (argument: Argument) => !argument.in && !argument.filter;

// Reads

/** At most this many rows of a list go to the model, with the count of all that matched (J24). */
export const MOST_ROWS = 50;

// What a reply carries that no answer needs.
const DROPPED = new Set(["position", "issue_order", "initials"]);

export type ReadResult = { reply: unknown; words: string };

/** Runs a read as the signed-in person, through the app's own route (J22). */
export async function runRead({ tool, values }: Call, signal: AbortSignal): Promise<ReadResult> {
  const query = new URLSearchParams(argumentsWhere(tool, isPlain, values) as Record<string, string>).toString();
  const path = filled(tool.path, values) + (query ? `?${query}` : "");
  const reply = await api<unknown>(path, { signal });
  if (!Array.isArray(reply)) return { reply: trimmed(reply), words: readWords(tool, reply) };
  const matching = reply.filter((row) => matches(row, tool, values));
  return {
    reply: { matched: matching.length, rows: matching.slice(0, MOST_ROWS).map(trimmed) },
    words: `Listed ${tool.name.replace(/^list_/, "").replaceAll("_", " ")}: ${matching.length}`,
  };
}

function matches(row: unknown, tool: Tool, values: Values) {
  return Object.entries(values).every(([key, wanted]) => {
    const filter = tool.arguments[key].filter;
    return !filter || passes(fieldOf(row, filter.field), filter.op as FilterOp, wanted);
  });
}

function fieldOf(row: unknown, field: string): unknown {
  return field.split(".").reduce<unknown>((value, part) => (value as Record<string, unknown> | null)?.[part], row);
}

function passes(value: unknown, op: FilterOp, wanted: unknown) {
  switch (op) {
    case "equals":
      return value === wanted;
    case "one_of":
      return (wanted as unknown[]).includes(value);
    case "contains":
      return typeof value === "string" && value.toLowerCase().includes(String(wanted).toLowerCase());
    case "from":
      return typeof value === "string" && value >= String(wanted);
    case "to":
      return typeof value === "string" && value <= String(wanted);
    case "present":
      return (value !== null && value !== undefined) === wanted;
  }
}

/** The reply as an answer needs it: money in dollars, as the app shows it, and nothing it doesn't need. */
export function trimmed(value: unknown): unknown {
  if (Array.isArray(value)) return value.slice(0, MOST_ROWS).map(trimmed);
  if (typeof value !== "object" || value === null) return value;
  const kept: Values = {};
  for (const [key, inner] of Object.entries(value)) {
    if (DROPPED.has(key)) continue;
    if (key.endsWith("_cents")) kept[key.replace(/_cents$/, "_dollars")] = dollars(inner);
    else kept[key] = trimmed(inner);
  }
  return kept;
}

function dollars(cents: unknown) {
  const number = Number(cents);
  return Number.isFinite(number) ? number / 100 : cents;
}

const READ_WORDS: Record<string, string> = {
  get_dashboard: "Read the dashboard",
  get_stages: "Read the stages",
  get_money_owed_to_us: "Read what customers owe",
  get_money_we_owe: "Read what we owe suppliers",
  get_company_settings: "Read the company settings",
};

function readWords(tool: Tool, reply: unknown) {
  if (READ_WORDS[tool.name]) return READ_WORDS[tool.name];
  if (tool.name === "search") return "Searched the records";
  const total = (reply as { total?: number }).total;
  if (tool.name.endsWith("_timeline")) return `Read a timeline: ${total ?? 0} entries`;
  return `Read ${nameOf(reply) ?? `the ${tool.name.replace(/^get_/, "")}`}`;
}

function nameOf(record: unknown): string | undefined {
  const { name, number, bill_number } = (record ?? {}) as Values;
  return [name, number, bill_number].find((each): each is string => typeof each === "string");
}

/** What a failed tool's row and the model are told: the backend's own message (J9, J21). */
export function failureOf(error: unknown): string {
  if (error instanceof Refusal) return error.message;
  if (!(error instanceof ApiError)) return "Something went wrong.";
  const fields = Object.values(error.fields);
  return fields.length > 0 ? `${error.message} ${fields.join(". ")}.` : error.message;
}

// Changes

/** One line of a change's card: a field, from what to what. A new record's fields have no from. */
export type CardLine = { label: string; from?: string; to: string; mono: boolean };

/** Exactly what a change will do, for the person to confirm (J10). */
export type Card = { title: string; lines: CardLine[]; notes: string[] };

type Stage = { key: string; name: string };

/** Reads what the change will touch, and says what will change, from what to what. Nothing is written. */
export async function cardFor(call: Call, signal: AbortSignal): Promise<Card> {
  const current = await currentRecord(call, signal);
  if (call.tool.name === "move_deal") return moveCard(current!, String(call.values.stage), signal);
  const fields = argumentsWhere(call.tool, isPlain, call.values);
  const lines: CardLine[] = [];
  for (const [key, value] of Object.entries(fields)) {
    const argument = call.tool.arguments[key];
    const to = await shown(argument, value, signal);
    if (!current) {
      lines.push({ label: argument.label ?? key, to, mono: isMono(argument) });
      continue;
    }
    const from = await shown(argument, current[key] ?? null, signal);
    if (from !== to) lines.push({ label: argument.label ?? key, from, to, mono: isMono(argument) });
  }
  return { title: titleOf(call, current), lines, notes: [] };
}

function titleOf({ tool, values }: Call, current: Values | undefined) {
  if (!current) {
    const name = typeof values.name === "string" ? ` ${values.name}` : "";
    return tool.noun === "activity" ? `Log a ${String(values.type ?? "note")}.` : `Add ${tool.noun}${name}.`;
  }
  const name = nameOf(current) ?? (typeof current.description === "string" ? `"${current.description}"` : "");
  return `Change ${tool.noun} ${name}.`.replace(/ \.$/, ".");
}

async function currentRecord({ tool, values }: Call, signal: AbortSignal): Promise<Values | undefined> {
  if (!tool.record) return undefined;
  if (tool.record === "timeline") return activityOn(values, signal);
  return api<Values>(filled(tool.record, values), { signal });
}

/** There's no route that reads one activity, so it's found on the deal's or the contact's timeline. */
async function activityOn(values: Values, signal: AbortSignal): Promise<Values> {
  const on = values.deal_id !== undefined ? `/deals/${values.deal_id}` : `/contacts/${values.contact_id}`;
  if (values.deal_id === undefined && values.contact_id === undefined) {
    throw new Refusal("Name the deal or the contact the activity is on.");
  }
  const { entries } = await api<{ entries: Values[] }>(`${on}/timeline?limit=500`, { signal });
  const found = entries.find((entry) => entry.kind === "activity" && entry.id === values.activity_id);
  if (!found) throw new Refusal("That activity isn't on that record's timeline.");
  return found;
}

async function moveCard(deal: Values, stage: string, signal: AbortSignal): Promise<Card> {
  const { stages } = await api<{ stages: Stage[] }>("/meta", { signal });
  const nameOfStage = (key: unknown) => stages.find((each) => each.key === key)?.name ?? String(key);
  const notes: string[] = [];
  if (stage !== deal.stage && (stage === "won" || stage === "lost")) notes.push("Close date set to today.");
  if (stage === "won" && stage !== deal.stage && deal.main_contact_id) {
    const contact = await api<Values>(`/contacts/${deal.main_contact_id}`, { signal });
    if (contact.status !== "customer") notes.push(`${String(contact.name)} becomes a customer.`);
  }
  return {
    title: `Move ${String(deal.name)} from ${nameOfStage(deal.stage)} to ${nameOfStage(stage)}.`,
    lines: [],
    notes,
  };
}

/** How the card shows a value: money, dates, names for ids, as the app shows them. */
async function shown(argument: Argument, value: unknown, signal: AbortSignal): Promise<string> {
  if (value === null || value === undefined || value === "") return "None";
  if (argument.names) {
    const record = await api<Values>(filled(argument.names, { value }), { signal }).catch(() => undefined);
    return (record && nameOf(record)) ?? `#${String(value)}`;
  }
  if (argument.format === "date") return formatDate(String(value));
  if (argument.label === "Value") return money(Number(value));
  if (argument.label === "Probability") return `${String(value)}%`;
  if (argument.type === "boolean") return value ? "Done" : "Not done";
  if (argument.enum) return capitalize(String(value));
  return String(value);
}

/** Numbers and dates show in JetBrains Mono, as they do across the app. */
function isMono(argument: Argument) {
  return (argument.type === "integer" && !argument.names) || argument.format === "date";
}

/** Makes the change through the same route the app's own form or board uses (J12). */
export async function runChange({ tool, values }: Call, signal: AbortSignal): Promise<ReadResult> {
  const body = argumentsWhere(tool, isPlain, values);
  const reply = await api<unknown>(filled(tool.path, values), {
    method: tool.method as "POST" | "PATCH",
    body,
    signal,
  });
  return { reply: trimmed(reply), words: changeWords({ tool, values }, reply) };
}

function changeWords({ tool, values }: Call, reply: unknown) {
  const name = nameOf(reply) ?? `the ${tool.noun}`;
  if (tool.name === "move_deal") return `Moved ${name} to ${capitalize(String(values.stage))}`;
  if (tool.noun === "activity")
    return tool.method === "POST" ? `Logged a ${String(values.type ?? "note")}` : "Changed an activity";
  return tool.method === "POST" ? `Added ${name}` : `Changed ${name}`;
}

/** The row's words while a tool runs. */
export function runningWords({ tool }: Call): string {
  if (tool.change) return tool.name === "move_deal" ? "Moving the deal" : `Saving the ${tool.noun}`;
  if (tool.name === "search") return "Searching the records";
  return `Reading ${tool.name.replace(/^(get|list)_/, "").replaceAll("_", " ")}`;
}

/** The row's words when a tool fails, before the backend's message. */
export function failedWords({ tool }: Call): string {
  if (tool.change) return `Couldn't save the ${tool.noun}`;
  return `Couldn't read ${tool.name.replace(/^(get|list)_/, "").replaceAll("_", " ")}`;
}
