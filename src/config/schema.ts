import { z } from 'zod/v4';

const PERIMETER_ID_RE = /^[a-z0-9][a-z0-9-]*[a-z0-9]$|^[a-z0-9]$/;

export const perimeterSchema = z.object({
  repo: z.string().regex(/^[^/]+\/[^/]+$/, 'Must be owner/repo format'),
  read: z.array(z.string()).default([]),
  write: z.array(z.string()).default([]),
  tools: z.array(z.string()).optional(),
  default_branch: z.string().optional(),
  branches: z.array(z.string()).optional(),
});

export const configSchema = z.object({
  perimeters: z.record(
    z.string().regex(PERIMETER_ID_RE, 'Perimeter ID must be URL-safe lowercase (a-z, 0-9, hyphens)'),
    perimeterSchema,
  ).default({}),
});

export type PerimeterConfig = z.infer<typeof perimeterSchema>;
export type AppConfig = z.infer<typeof configSchema>;

export interface ResolvedPerimeter {
  id: string;
  repo: string;
  owner: string;
  repoName: string;
  read: string[];
  write: string[];
  tools: string[] | null;
  /** Repository default branch (always allowed, cannot be removed). */
  defaultBranch: string;
  /** Allowlist of branch names the orchestrator may bind. */
  branches: string[];
}

export function resolvePerimeter(id: string, config: PerimeterConfig): ResolvedPerimeter {
  const [owner, repoName] = config.repo.split('/');
  const defaultBranch = config.default_branch ?? 'main';
  const branches = config.branches?.length
    ? Array.from(new Set([defaultBranch, ...config.branches]))
    : [defaultBranch];
  return {
    id,
    repo: config.repo,
    owner,
    repoName,
    read: config.read,
    write: config.write,
    tools: config.tools ?? null,
    defaultBranch,
    branches,
  };
}
