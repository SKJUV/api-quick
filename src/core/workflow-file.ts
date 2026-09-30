import { readFileSync } from "node:fs";
import { parse } from "yaml";
import type { WorkflowStep } from "./workflow.js";

export interface WorkflowFileStep {
  id: string;
  name: string;
  method: string;
  url: string;
  body?: string;
  headers?: Record<string, string>;
  extract?: Record<string, string>;
  expectStatus?: number;
}

export interface WorkflowFile {
  name: string;
  baseUrl?: string;
  steps: WorkflowFileStep[];
}

export function loadWorkflowFile(filePath: string): WorkflowFile {
  const document = parse(readFileSync(filePath, "utf8")) as WorkflowFile;
  if (!document?.steps?.length) {
    throw new Error(`Workflow file has no steps: ${filePath}`);
  }
  return document;
}

export function toEngineSteps(file: WorkflowFile): WorkflowStep[] {
  return file.steps.map((step) => ({
    id: step.id,
    name: step.name,
    method: step.method,
    urlTemplate: step.url,
    bodyTemplate: step.body,
    headers: step.headers,
    extractors: step.extract,
  }));
}
