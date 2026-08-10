import type { ServerHandle } from '../../../src/server/http.js';

export interface World {
  serverHandle?: ServerHandle;
  lastExitCode?: number;
  lastStdout?: string;
  lastStderr?: string;
  lastResponse?: { status: number; body: any; raw?: string };
  lastCreateError?: string;
}

export const world: World = {};

export function resetWorldTransient(): void {
  world.lastExitCode = undefined;
  world.lastStdout = undefined;
  world.lastStderr = undefined;
  world.lastResponse = undefined;
  world.lastCreateError = undefined;
}

export function baseUrl(): string {
  if (!world.serverHandle) throw new Error('Server is not running');
  return `http://127.0.0.1:${world.serverHandle.port}`;
}
