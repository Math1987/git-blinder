/** Standard fixture for acme/platform — see features/support/world.md */

export const FIXTURE_OWNER = 'acme';
export const FIXTURE_REPO = 'platform';
export const FIXTURE_DEFAULT_BRANCH = 'main';

/** Repos visible to the authenticated fixture user. */
export const FIXTURE_REPOS = [
  { full_name: 'acme/platform', name: 'platform', owner: 'acme', private: false, default_branch: 'main' },
  { full_name: 'acme/docs', name: 'docs', owner: 'acme', private: false, default_branch: 'main' },
];

export interface FixtureFile {
  path: string;
  content: string;
}

/** Files present on main (and inherited unless overridden). */
export const MAIN_FILES: FixtureFile[] = [
  { path: 'infra/aws/a.tf', content: 'resource "aws_vpc" "main" {}\n' },
  { path: 'infra/aws/b.tf', content: 'resource "aws_subnet" "main" {}\n' },
  { path: 'infra/docs/runbook.md', content: '# Infra runbook\n' },
  { path: 'apps/landing/page.tsx', content: 'export default function Page() { return null }\n' },
  { path: 'apps/landing/styles.css', content: 'body { margin: 0 }\n' },
  { path: 'README.md', content: '# acme/platform\n' },
];

/** Diff tip ↔ main (merge-base): paths changed on each non-default branch. */
export const BRANCH_DIFFS: Record<string, string[]> = {
  'infra-only': ['infra/aws/a.tf'],
  'landing-only': ['apps/landing/page.tsx'],
  'mixed-work': ['infra/aws/a.tf', 'README.md'],
};

export const BRANCHES = [
  { name: 'main', sha: 'sha-main' },
  { name: 'infra-only', sha: 'sha-infra-only' },
  { name: 'landing-only', sha: 'sha-landing-only' },
  { name: 'mixed-work', sha: 'sha-mixed-work' },
];

/** Extra/override file contents per branch (ref). */
export const BRANCH_FILES: Record<string, FixtureFile[]> = {
  'mixed-work': [
    { path: 'infra/aws/a.tf', content: 'resource "aws_vpc" "mixed" {}\n' },
    { path: 'README.md', content: '# mixed-work readme\n' },
  ],
  'infra-only': [
    { path: 'infra/aws/a.tf', content: 'resource "aws_vpc" "infra_only" {}\n' },
  ],
  'landing-only': [
    { path: 'apps/landing/page.tsx', content: 'export default function LandingOnly() { return null }\n' },
  ],
};

export function resolveFile(path: string, ref?: string): FixtureFile | null {
  const branch = ref && ref !== 'HEAD' ? ref : FIXTURE_DEFAULT_BRANCH;
  const overrides = BRANCH_FILES[branch] ?? [];
  const fromOverride = overrides.find((f) => f.path === path);
  if (fromOverride) return fromOverride;
  if (branch === FIXTURE_DEFAULT_BRANCH || BRANCH_DIFFS[branch]) {
    return MAIN_FILES.find((f) => f.path === path) ?? null;
  }
  return null;
}

export interface FixtureCommit {
  sha: string;
  message: string;
  author: string;
  date: string;
  /** Paths changed in this commit (for path= filtering and get_commit). */
  files: string[];
}

/** Commits reachable from each branch tip (newest first). */
export const BRANCH_COMMITS: Record<string, FixtureCommit[]> = {
  main: [
    {
      sha: 'c-main-readme',
      message: 'docs: touch readme',
      author: 'alice',
      date: '2026-01-03T00:00:00Z',
      files: ['README.md'],
    },
    {
      sha: 'c-main-infra',
      message: 'infra: add vpc',
      author: 'bob',
      date: '2026-01-02T00:00:00Z',
      files: ['infra/aws/a.tf'],
    },
  ],
  'mixed-work': [
    {
      sha: 'c-pure-out',
      message: 'landing: tweak page',
      author: 'alice',
      date: '2026-02-03T00:00:00Z',
      files: ['apps/landing/page.tsx'],
    },
    {
      sha: 'c-mixed',
      message: 'chore: infra + readme',
      author: 'bob',
      date: '2026-02-02T00:00:00Z',
      files: ['infra/aws/a.tf', 'README.md'],
    },
    {
      sha: 'c-infra',
      message: 'infra: add subnet',
      author: 'carol',
      date: '2026-02-01T00:00:00Z',
      files: ['infra/aws/b.tf'],
    },
  ],
  'infra-only': [
    {
      sha: 'c-infra-only',
      message: 'infra-only tip',
      author: 'bob',
      date: '2026-02-04T00:00:00Z',
      files: ['infra/aws/a.tf'],
    },
  ],
  'landing-only': [
    {
      sha: 'c-landing-only',
      message: 'landing-only tip',
      author: 'alice',
      date: '2026-02-04T00:00:00Z',
      files: ['apps/landing/page.tsx'],
    },
  ],
};

export function listFixtureCommits(ref: string, pathFilter?: string | null): FixtureCommit[] {
  const commits = BRANCH_COMMITS[ref] ?? BRANCH_COMMITS[FIXTURE_DEFAULT_BRANCH] ?? [];
  if (!pathFilter) return commits;
  return commits.filter((c) =>
    c.files.some((f) => f === pathFilter || f.startsWith(`${pathFilter}/`)),
  );
}

export function getFixtureCommit(sha: string): FixtureCommit | null {
  for (const commits of Object.values(BRANCH_COMMITS)) {
    const found = commits.find((c) => c.sha === sha);
    if (found) return found;
  }
  return null;
}
