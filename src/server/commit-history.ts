import type { Octokit } from '@octokit/rest';
import type { ResolvedPerimeter } from '../config/schema.js';
import { filterCommitFiles } from '../core/filter.js';
import { pathPrefixesFromRead } from '../core/path-prefix.js';
import { createToolHandlers } from '../core/tool-handlers.js';

export class CommitNotFoundError extends Error {
  constructor(sha: string) {
    super(`Commit "${sha}" not found`);
    this.name = 'CommitNotFoundError';
  }
}

export class BranchNotAllowedForHistoryError extends Error {
  constructor(id: string, branch: string) {
    super(`Branch "${branch}" is not allowed on perimeter "${id}"`);
    this.name = 'BranchNotAllowedForHistoryError';
  }
}

export interface ListedCommit {
  sha: string;
  message: string;
  author: string;
  date?: string;
}

export interface CommitDetails {
  sha: string;
  message: string;
  author: string;
  date?: string;
  files: Array<{ filename: string; [key: string]: unknown }>;
  omitted_count: number;
}

function resolveBranch(perimeter: ResolvedPerimeter, branch?: string): string {
  const bound = branch ?? perimeter.defaultBranch;
  if (!perimeter.branches.includes(bound)) {
    throw new BranchNotAllowedForHistoryError(perimeter.id, bound);
  }
  return bound;
}

/**
 * List commits for a perimeter on an allowlisted branch, using GitHub path=
 * prefixes derived from read globs.
 */
export async function listPerimeterCommits(
  octokit: Octokit,
  perimeter: ResolvedPerimeter,
  branch?: string,
): Promise<{ branch: string; path_filter: string[]; commits: ListedCommit[]; total: number }> {
  const boundBranch = resolveBranch(perimeter, branch);
  const prefixes = pathPrefixesFromRead(perimeter.read);
  if (prefixes.length === 0) {
    return { branch: boundBranch, path_filter: [], commits: [], total: 0 };
  }

  const raw = createToolHandlers(octokit);
  const seen = new Map<string, ListedCommit>();

  for (const prefix of prefixes) {
    const result = await raw.list_commits({
      owner: perimeter.owner,
      repo: perimeter.repoName,
      sha: boundBranch,
      path: prefix,
    });
    const parsed = JSON.parse(result.content[0].text);
    for (const c of parsed.commits ?? []) {
      if (!seen.has(c.sha)) {
        seen.set(c.sha, {
          sha: c.sha,
          message: c.message,
          author: c.author,
          date: c.date,
        });
      }
    }
  }

  const commits = [...seen.values()];
  return {
    branch: boundBranch,
    path_filter: prefixes,
    commits,
    total: commits.length,
  };
}

/**
 * Show one commit filtered to the perimeter read scope.
 * Purely out-of-scope commits are not found.
 */
export async function getPerimeterCommit(
  octokit: Octokit,
  perimeter: ResolvedPerimeter,
  sha: string,
  branch?: string,
): Promise<CommitDetails> {
  // Validate branch allowlist when provided (connection binding analogue).
  if (branch !== undefined) {
    resolveBranch(perimeter, branch);
  }

  const raw = createToolHandlers(octokit);
  const result = await raw.get_commit({
    owner: perimeter.owner,
    repo: perimeter.repoName,
    sha,
  });

  if (result.content[0].text.startsWith('Not found:')) {
    throw new CommitNotFoundError(sha);
  }

  const parsed = JSON.parse(result.content[0].text);
  const filtered = filterCommitFiles(perimeter, parsed.files ?? []);
  if (filtered.files.length === 0) {
    throw new CommitNotFoundError(sha);
  }

  return {
    sha: parsed.sha,
    message: parsed.message,
    author: parsed.author,
    date: parsed.date,
    files: filtered.files,
    omitted_count: filtered.omitted_count,
  };
}
