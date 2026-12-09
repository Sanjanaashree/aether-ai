import { capabilities, env } from "../config/env.js";

export interface SandboxExecutionRequest {
  projectId: string;
  language: string;
  entryFile: string;
  files: Array<{ path: string; content: string }>;
  command: string;
}

export interface SandboxExecutionResult {
  available: boolean;
  executed: boolean;
  exitCode: number | null;
  stdout: string;
  stderr: string;
  message: string;
  limits: {
    cpuMillis: number;
    memoryMb: number;
    timeoutMs: number;
    networkAccess: boolean;
  };
}

const DEFAULT_LIMITS = {
  cpuMillis: 500,
  memoryMb: 256,
  timeoutMs: 10_000,
  networkAccess: false
};

export function normalizeProjectPath(inputPath: string): string {
  const cleaned = inputPath.replace(/\\/g, "/").replace(/^\/+/, "");
  if (!cleaned || cleaned.includes("..") || cleaned.includes("\0")) {
    throw new Error("Invalid project file path");
  }
  return cleaned;
}

export function getSandboxStatus() {
  const available = capabilities.hasExecutionSandbox();
  return {
    available,
    mode: available ? "remote-isolated-worker" : "disabled-on-api-host",
    limits: DEFAULT_LIMITS,
    message: available
      ? "Isolated execution worker configured."
      : "Isolated code execution container is not configured (EXECUTION_SANDBOX_URL unset). Arbitrary code execution is strictly disabled on the main Express host."
  };
}

export async function runInIsolatedSandbox(
  req: SandboxExecutionRequest
): Promise<SandboxExecutionResult> {
  if (!capabilities.hasExecutionSandbox()) {
    return {
      available: false,
      executed: false,
      exitCode: null,
      stdout: "",
      stderr: "",
      message:
        "Execution sandbox unavailable: EXECUTION_SANDBOX_URL is not configured. Arbitrary user code is never executed on the Express API server.",
      limits: DEFAULT_LIMITS
    };
  }

  // Validate all file paths before dispatching to isolated worker
  const safeFiles = req.files.map((f) => ({
    path: normalizeProjectPath(f.path),
    content: f.content
  }));

  const response = await fetch(`${env.EXECUTION_SANDBOX_URL.replace(/\/$/, "")}/execute`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(env.EXECUTION_SANDBOX_TOKEN
        ? { Authorization: `Bearer ${env.EXECUTION_SANDBOX_TOKEN}` }
        : {})
    },
    body: JSON.stringify({
      projectId: req.projectId,
      language: req.language,
      entryFile: normalizeProjectPath(req.entryFile),
      files: safeFiles,
      command: req.command,
      limits: DEFAULT_LIMITS
    })
  });

  if (!response.ok) {
    return {
      available: true,
      executed: false,
      exitCode: null,
      stdout: "",
      stderr: `Sandbox worker error (${response.status})`,
      message: "Remote execution worker failed to run task.",
      limits: DEFAULT_LIMITS
    };
  }

  const data = (await response.json()) as {
    exitCode?: number;
    stdout?: string;
    stderr?: string;
  };

  return {
    available: true,
    executed: true,
    exitCode: data.exitCode ?? 0,
    stdout: data.stdout ?? "",
    stderr: data.stderr ?? "",
    message: "Executed inside isolated sandbox worker.",
    limits: DEFAULT_LIMITS
  };
}
