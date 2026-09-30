import { createServer } from "node:http";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { sniffProjectRoutes } from "../../src/core/ast-sniffer.js";
import { executeCollection } from "../../src/core/collection.js";
import { WorkflowEngine } from "../../src/core/workflow.js";
import { loadWorkflowFile, toEngineSteps } from "../../src/core/workflow-file.js";

const root = path.resolve(__dirname, "../..");

describe("route fixtures", () => {
  it("discovers Express routes", () => {
    const routes = sniffProjectRoutes(path.join(root, "examples/express-app"));
    const keys = routes.map((route) => `${route.method} ${route.path}`).sort();
    expect(keys).toEqual(["GET /health", "GET /me", "POST /login"]);
    expect(routes.every((route) => route.framework === "Express/Fastify/Hono")).toBe(true);
  });

  it("discovers FastAPI routes", () => {
    const routes = sniffProjectRoutes(path.join(root, "examples/fastapi-app"));
    const keys = routes.map((route) => `${route.method} ${route.path}`).sort();
    expect(keys).toEqual(["GET /health", "POST /login"]);
    expect(routes.every((route) => route.framework === "FastAPI/Flask")).toBe(true);
  });

  it("discovers a Nest controller route", () => {
    const routes = sniffProjectRoutes(path.join(root, "examples/nest-app"));
    expect(routes).toEqual(
      expect.arrayContaining([expect.objectContaining({ method: "GET", path: "/health", framework: "NestJS" })]),
    );
  });
});

describe("collection and workflow", () => {
  it("passes and fails assertions, then logs in", async () => {
    const server = createServer((req, res) => {
      if (req.url === "/health") {
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify({ status: "ok" }));
        return;
      }
      if (req.url === "/login") {
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify({ token: "session-token" }));
        return;
      }
      if (req.url === "/me") {
        const ok = req.headers.authorization === "Bearer session-token";
        res.writeHead(ok ? 200 : 401, { "content-type": "application/json" });
        res.end(JSON.stringify(ok ? { user: "ada" } : { error: "unauthorized" }));
        return;
      }
      res.writeHead(404);
      res.end();
    });

    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("no port");
    const baseUrl = `http://127.0.0.1:${address.port}`;

    const pass = await executeCollection(
      {
        version: 1,
        routes: [
          { method: "GET", path: "/health", expectStatus: 200, expectJson: [{ path: "$.status", equals: "ok" }] },
        ],
      },
      baseUrl,
    );
    const fail = await executeCollection(
      {
        version: 1,
        routes: [{ method: "GET", path: "/health", expectJson: [{ path: "$.status", equals: "down" }] }],
      },
      baseUrl,
    );
    expect(pass).toBe(0);
    expect(fail).toBe(1);

    const workflow = loadWorkflowFile(path.join(root, "examples/express-app/login-then-me.yml"));
    const engine = new WorkflowEngine();
    const results = await engine.runWorkflow(toEngineSteps(workflow), { baseUrl });
    expect(results[0]?.extractedValues.authToken).toBe("session-token");
    expect(results[1]?.status).toBe(200);

    await new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
  });
});
