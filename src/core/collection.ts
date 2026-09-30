import { writeFileSync } from "node:fs";
import { evaluateJsonAssertion } from "../cli/assertions.js";
import type { HttpMethod } from "../types/index.js";
import type { DiscoveredRoute } from "./ast-sniffer.js";
import { CoreHttpEngine } from "./http.js";

export interface CollectionAssertion {
  path: string;
  equals: string;
}

export interface CollectionRoute {
  method: string;
  path: string;
  file?: string;
  line?: number;
  framework?: string;
  expectStatus?: number;
  expectJson?: CollectionAssertion[];
}

export interface CollectionFile {
  version: 1;
  baseUrl?: string;
  routes: CollectionRoute[];
}

export function collectionFromRoutes(routes: DiscoveredRoute[], baseUrl?: string): CollectionFile {
  return {
    version: 1,
    baseUrl,
    routes: routes.map((route) => ({
      method: route.method,
      path: route.path,
      file: route.file,
      line: route.line,
      framework: route.framework,
    })),
  };
}

export function writeCollection(filePath: string, collection: CollectionFile): void {
  writeFileSync(filePath, `${JSON.stringify(collection, null, 2)}\n`, "utf8");
}

export async function executeCollection(collection: CollectionFile, baseUrl: string): Promise<number> {
  const engine = new CoreHttpEngine();
  const root = baseUrl.replace(/\/$/, "");
  let failed = false;

  for (const route of collection.routes) {
    const url = route.path.startsWith("http")
      ? route.path
      : `${root}${route.path.startsWith("/") ? "" : "/"}${route.path}`;
    const response = await engine.execute({
      url,
      method: route.method as HttpMethod,
      headers: {},
      timeoutMs: 10000,
      followRedirects: true,
      tlsVerify: true,
    });

    if (route.expectStatus !== undefined && response.status !== route.expectStatus) {
      console.error(
        `Assertion failed: ${route.method} ${route.path} expected ${route.expectStatus}, got ${response.status}`,
      );
      failed = true;
    }

    if (route.expectJson?.length) {
      let body: unknown;
      try {
        body = JSON.parse(response.body);
      } catch {
        body = undefined;
      }
      for (const assertion of route.expectJson) {
        const result = evaluateJsonAssertion(body, assertion.path, assertion.equals);
        if (!result.passed) {
          console.error(`Assertion failed: ${route.method} ${route.path} ${result.message}`);
          failed = true;
        }
      }
    }
  }

  return failed ? 1 : 0;
}
