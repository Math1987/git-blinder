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
