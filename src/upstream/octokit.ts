import { Octokit } from '@octokit/rest';
import type { Upstream } from './types.js';
import { createToolHandlers, toolSchemas } from '../core/tool-handlers.js';
import { z } from 'zod/v4';

export interface GitHubIdentity {
  login: string;
  name: string | null;
  scopes: string[];
}

export async function createOctokitUpstream(token: string): Promise<{ upstream: Upstream; identity: GitHubIdentity }> {
  const baseUrl = process.env.GITHUB_API_URL;
  const octokit = new Octokit({ auth: token, ...(baseUrl ? { baseUrl } : {}) });

  const res = await octokit.rest.users.getAuthenticated();
  const scopes = (res.headers['x-oauth-scopes'] ?? '')
    .split(',')
    .map((s: string) => s.trim())
    .filter(Boolean);

  const identity: GitHubIdentity = {
    login: res.data.login,
    name: res.data.name ?? null,
    scopes,
  };

  const handlers = createToolHandlers(octokit);

  const upstream: Upstream = {
    octokit,
    async call(tool: string, args: Record<string, unknown>) {
      const schema = toolSchemas[tool as keyof typeof toolSchemas];
      if (!schema) throw new Error(`Unknown tool: ${tool}`);
      const validated = z.coerce(schema).parse(args);
      const handler = handlers[tool as keyof typeof handlers];
      return handler(validated as any);
    },
  };

  return { upstream, identity };
}
