import http from "node:http";

/** A message in the conversation, as OpenRouter's chat completions API carries it. */
export type ChatMessage = {
  role: string;
  content: string | null;
  tool_calls?: { id: string; function: { name: string; arguments: string } }[];
  tool_call_id?: string;
};

/** What the backend sent: the model, the instructions and conversation, and the tools. */
export type ChatRequest = { model: string; messages: ChatMessage[]; tools: { function: { name: string } }[] };

/** The model's next step: words, or tools to run, each a name and its arguments. */
export type Step = { text: string } | { tools: { name: string; arguments: object }[] };

/**
 * Decides the next step from the messages since the person's question: the model's own
 * earlier steps and the tools' results, so a script can read what a tool returned.
 */
export type Script = (sinceQuestion: ChatMessage[]) => Step;

/**
 * Stands in for OpenRouter on this Playwright worker's own port, where test-servers.mjs
 * points the worker's backend, so no test calls a real model. It answers from a script
 * keyed by the person's words, and can be told to answer with one of OpenRouter's errors.
 */
export class FakeOpenRouter {
  readonly requests: ChatRequest[] = [];
  private scripts = new Map<string, Script>();
  private failure: number | null = null;
  private server: http.Server | null = null;

  async start(port: number) {
    this.server = http.createServer((request, response) => void this.answer(request, response));
    await new Promise<void>((resolve, reject) => {
      this.server!.once("error", reject);
      this.server!.listen(port, "127.0.0.1", resolve);
    });
  }

  async stop() {
    await new Promise<void>((resolve) => (this.server ? this.server.close(() => resolve()) : resolve()));
  }

  /** Forgets every script and failure, for the next test. */
  reset() {
    this.requests.length = 0;
    this.scripts.clear();
    this.failure = null;
  }

  /** How the model answers this question, step by step. */
  on(question: string, script: Script) {
    this.scripts.set(question, script);
  }

  /** Answers every request with this status, as OpenRouter does when a limit is reached (429). */
  failWith(status: number | null) {
    this.failure = status;
  }

  private async answer(request: http.IncomingMessage, response: http.ServerResponse) {
    const chunks: Buffer[] = [];
    for await (const chunk of request) chunks.push(chunk as Buffer);
    const body = JSON.parse(Buffer.concat(chunks).toString()) as ChatRequest;
    this.requests.push(body);
    if (request.url !== "/api/v1/chat/completions" || request.headers.authorization !== "Bearer test-key") {
      return send(response, 404, { error: { message: "Not found" } });
    }
    if (this.failure !== null) return send(response, this.failure, { error: { code: this.failure } });
    const asked = body.messages.findLastIndex((message) => message.role === "user");
    const script = this.scripts.get(body.messages[asked]?.content ?? "");
    const step = script ? script(body.messages.slice(asked + 1)) : { text: "I don't know that one." };
    send(response, 200, { choices: [{ message: messageFor(step, body.messages.length) }] });
  }
}

function messageFor(step: Step, turn: number) {
  if ("text" in step) return { role: "assistant", content: step.text };
  return {
    role: "assistant",
    content: null,
    tool_calls: step.tools.map((tool, index) => ({
      id: `call_${turn}_${index}`,
      type: "function",
      function: { name: tool.name, arguments: JSON.stringify(tool.arguments) },
    })),
  };
}

function send(response: http.ServerResponse, status: number, body: unknown) {
  response.writeHead(status, { "content-type": "application/json" });
  response.end(JSON.stringify(body));
}

/** The results of the tools the model last asked for, read back as JSON. */
export function toolResults(sinceQuestion: ChatMessage[]): unknown[] {
  return sinceQuestion
    .filter((message) => message.role === "tool")
    .map((message) => JSON.parse(stripMarking(message.content ?? "")));
}

/** The backend marks each tool result as data from the records (J14). */
function stripMarking(content: string) {
  return content.replace(/^<records>\n/, "").replace(/\n<\/records>$/, "");
}
