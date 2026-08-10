import type { Octokit } from '@octokit/rest';

export interface Upstream {
  octokit: Octokit;
  call(tool: string, args: Record<string, unknown>): Promise<{ content: { type: 'text'; text: string }[] }>;
}
