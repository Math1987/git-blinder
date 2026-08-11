import type { ServerHandle } from '../../../src/server/http.js';

/** Same token passed to createAppServer in the Cucumber harness. */
export const OPS_TOKEN = 'fake_test_token';

export function opsHeaders(extra: Record<string, string> = {}): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${OPS_TOKEN}`,
    ...extra,
  };
}

export interface AgentSession {
  id: string;
  perimeterId: string;
  branch: string;
  mcpPath: string;
  lastStatus?: number;
  lastBody?: any;
  lastRaw?: string;
  lastText?: string;
}

export interface World {
  serverHandle?: ServerHandle;
  lastExitCode?: number;
  lastStdout?: string;
  lastStderr?: string;
  lastResponse?: { status: number; body: any; raw?: string };
  lastCreateError?: string;
  agents: Map<string, AgentSession>;
  lastOrchestratorStatus?: number;
  lastOrchestratorBody?: any;
}

export const world: World = {
  agents: new Map(),
};

export function resetWorldTransient(): void {
  world.lastExitCode = undefined;
  world.lastStdout = undefined;
  world.lastStderr = undefined;
  world.lastResponse = undefined;
  world.lastCreateError = undefined;
  world.agents = new Map();
  world.lastOrchestratorStatus = undefined;
  world.lastOrchestratorBody = undefined;
}

export function baseUrl(): string {
  if (!world.serverHandle) throw new Error('Server is not running');
  return `http://127.0.0.1:${world.serverHandle.port}`;
}

export function getAgent(id: string): AgentSession {
  const agent = world.agents.get(id);
  if (!agent) throw new Error(`Agent ${id} is not connected`);
  return agent;
}
