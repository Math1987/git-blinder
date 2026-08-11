/** Shared HTTP helpers for operator CLI commands. */

export const DEFAULT_URL = 'http://127.0.0.1:7400';

export function resolveOpsToken(flags: Record<string, string>): string {
  const token = flags.token ?? process.env.GITHUB_TOKEN;
  if (!token) {
    console.error(
      'Error: an ops token is required for API commands.\n'
      + 'Use --token <TOKEN> or set GITHUB_TOKEN (same token used to start the server).',
    );
    process.exit(1);
  }
  return token;
}

export async function api(
  url: string,
  path: string,
  token: string,
  init?: RequestInit,
): Promise<{ status: number; body: any }> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
  const extra = init?.headers;
  if (extra && typeof extra === 'object' && !(extra instanceof Headers)) {
    Object.assign(headers, extra as Record<string, string>);
  }

  const res = await fetch(`${url.replace(/\/$/, '')}${path}`, {
    ...init,
    headers,
  });
  const text = await res.text();
  let body: any;
  try {
    body = text ? JSON.parse(text) : undefined;
  } catch {
    body = { error: text };
  }
  return { status: res.status, body };
}
