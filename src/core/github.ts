import { Octokit } from '@octokit/rest';

export interface GitHubIdentity {
  login: string;
  name: string | null;
  scopes: string[];
}

export async function createGitHubClient(token: string): Promise<{ octokit: Octokit; identity: GitHubIdentity }> {
  const baseUrl = process.env.GITHUB_API_URL;
  const octokit = new Octokit({ auth: token, ...(baseUrl ? { baseUrl } : {}) });

  const res = await octokit.rest.users.getAuthenticated();
  const scopes = (res.headers['x-oauth-scopes'] ?? '')
    .split(',')
    .map((s: string) => s.trim())
    .filter(Boolean);

  return {
    octokit,
    identity: {
      login: res.data.login,
      name: res.data.name ?? null,
      scopes,
    },
  };
}
