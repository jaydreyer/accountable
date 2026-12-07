import assert from "node:assert/strict";
import http from "node:http";
import { after, test } from "node:test";
import { configuredPort, inUseMessage, portStatus } from "./port.mjs";

const servers = [];
after(() => servers.forEach((s) => s.close()));

function listen(handler) {
  return new Promise((resolve) => {
    const server = http.createServer(handler);
    servers.push(server);
    server.listen(0, "127.0.0.1", () => resolve(server.address().port));
  });
}

function freePort() {
  return new Promise((resolve) => {
    const server = http.createServer();
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

test("[X1] a port nobody listens on is free", async () => {
  assert.equal(await portStatus(await freePort()), "free");
});

test("[X1] a server answering /api/v1/stages like Accountable is already running", async () => {
  const port = await listen((req, res) => {
    if (req.url === "/api/v1/stages") {
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({ data: [{ id: "new" }, { id: "negotiation" }] }));
    } else {
      res.statusCode = 404;
      res.end();
    }
  });
  assert.equal(await portStatus(port), "accountable");
});

test("[X1] any other server means the port is in use", async () => {
  const port = await listen((_req, res) => res.end("<h1>Some other app</h1>"));
  assert.equal(await portStatus(port), "in_use");
  assert.match(inUseMessage(port), new RegExp(`port ${port}`));
  assert.match(inUseMessage(port), /ACCOUNTABLE_PORT=8001/);
});

test("[X1] ACCOUNTABLE_PORT is read, with 8000 as the default", () => {
  assert.equal(configuredPort({}), 8000);
  assert.equal(configuredPort({ ACCOUNTABLE_PORT: "8123" }), 8123);
  assert.equal(configuredPort({ ACCOUNTABLE_PORT: "not a port" }), 8000);
});
