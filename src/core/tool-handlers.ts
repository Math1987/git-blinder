import type { Octokit } from '@octokit/rest';
import { z } from 'zod/v4';
import { createGunzip } from 'node:zlib';
import { Readable } from 'node:stream';
import { extract as tarExtract } from 'tar-stream';

const fileChange = z.object({
  path: z.string().describe('File path within the repository'),
  content: z.string().describe('New file content (plain text)'),
});

export const toolSchemas = {
  get_tree: z.object({
    owner: z.string().optional().describe('Repository owner (user or org). Bound by perimeter when connected to /mcp/<id>.'),
    repo: z.string().optional().describe('Repository name. Bound by perimeter when connected to /mcp/<id>.'),
    ref: z.string().optional().describe('Branch, tag, or commit SHA (defaults to default branch)'),
  }),

  get_file: z.object({
    owner: z.string().optional().describe('Repository owner (user or org). Bound by perimeter when connected to /mcp/<id>.'),
    repo: z.string().optional().describe('Repository name. Bound by perimeter when connected to /mcp/<id>.'),
    path: z.string().describe('File path within the repository'),
    ref: z.string().optional().describe('Branch, tag, or commit SHA (defaults to default branch)'),
  }),

  get_files: z.object({
    owner: z.string().optional().describe('Repository owner (user or org). Bound by perimeter when connected to /mcp/<id>.'),
    repo: z.string().optional().describe('Repository name. Bound by perimeter when connected to /mcp/<id>.'),
    ref: z.string().optional().describe('Branch, tag, or commit SHA (defaults to default branch)'),
    paths: z.array(z.string()).optional().describe('File paths to retrieve. If omitted, all files are returned.'),
  }),

  push_files: z.object({
    owner: z.string().optional().describe('Repository owner (user or org). Bound by perimeter when connected to /mcp/<id>.'),
    repo: z.string().optional().describe('Repository name. Bound by perimeter when connected to /mcp/<id>.'),
    branch: z.string().describe('Target branch name'),
    message: z.string().describe('Commit message'),
    files: z.array(fileChange).min(1).describe('Files to create or update'),
  }),

  list_branches: z.object({
    owner: z.string().optional().describe('Repository owner (user or org). Bound by perimeter when connected to /mcp/<id>.'),
    repo: z.string().optional().describe('Repository name. Bound by perimeter when connected to /mcp/<id>.'),
    per_page: z.number().optional().default(30).describe('Results per page (max 100)'),
    page: z.number().optional().default(1).describe('Page number'),
  }),

  list_commits: z.object({
    owner: z.string().optional().describe('Repository owner (user or org). Bound by perimeter when connected to /mcp/<id>.'),
    repo: z.string().optional().describe('Repository name. Bound by perimeter when connected to /mcp/<id>.'),
    sha: z.string().optional().describe('Branch name or commit SHA to list commits from'),
    path: z.string().optional().describe('Only commits touching this file path'),
    per_page: z.number().optional().default(30).describe('Results per page (max 100)'),
    page: z.number().optional().default(1).describe('Page number'),
  }),

  get_commit: z.object({
    owner: z.string().optional().describe('Repository owner (user or org). Bound by perimeter when connected to /mcp/<id>.'),
    repo: z.string().optional().describe('Repository name. Bound by perimeter when connected to /mcp/<id>.'),
    sha: z.string().describe('Commit SHA to inspect'),
  }),

  compare: z.object({
    owner: z.string().optional().describe('Repository owner (user or org). Bound by perimeter when connected to /mcp/<id>.'),
    repo: z.string().optional().describe('Repository name. Bound by perimeter when connected to /mcp/<id>.'),
    base: z.string().describe('Base branch or commit SHA'),
    head: z.string().describe('Head branch or commit SHA'),
  }),
} as const;

function text(value: string) {
  return { content: [{ type: 'text' as const, text: value }] };
}

function json(value: unknown) {
  return text(JSON.stringify(value, null, 2));
}

export function createToolHandlers(octokit: Octokit) {
  return {
    async get_tree(args: z.infer<typeof toolSchemas.get_tree>) {
      const ref = args.ref ?? 'HEAD';

      const refRes = await octokit.rest.git.getRef({
        owner: args.owner,
        repo: args.repo,
        ref: ref === 'HEAD' ? 'heads/main' : (ref.includes('/') ? ref : `heads/${ref}`),
      }).catch(async () => {
        const commitRes = await octokit.rest.repos.getCommit({
          owner: args.owner,
          repo: args.repo,
          ref,
        });
        return { data: { object: { sha: commitRes.data.sha } } };
      });

      const commitSha = refRes.data.object.sha;
      const commitData = await octokit.rest.git.getCommit({
        owner: args.owner,
        repo: args.repo,
        commit_sha: commitSha,
      });

      const treeRes = await octokit.rest.git.getTree({
        owner: args.owner,
        repo: args.repo,
        tree_sha: commitData.data.tree.sha,
        recursive: 'true',
      });

      const entries = treeRes.data.tree
        .filter((e) => e.type === 'blob')
        .map((e) => ({
          path: e.path!,
          size: e.size ?? 0,
        }));

      return json({
        ref,
        sha: commitSha,
        total_files: entries.length,
        truncated: treeRes.data.truncated,
        files: entries,
      });
    },

    async get_file(args: z.infer<typeof toolSchemas.get_file>) {
      try {
        const res = await octokit.rest.repos.getContent({
          owner: args.owner,
          repo: args.repo,
          path: args.path,
          ref: args.ref,
        });

        const data = res.data;
        if (Array.isArray(data)) {
          const entries = data.map((e) => ({ name: e.name, type: e.type, path: e.path, size: e.size }));
          return json({ type: 'directory', entries });
        }

        if (data.type !== 'file' || !('content' in data)) {
          return json({ type: data.type, path: data.path, size: data.size });
        }

        const content = Buffer.from(data.content, 'base64').toString('utf-8');
        return json({
          path: data.path,
          sha: data.sha,
          size: data.size,
          content,
        });
      } catch (err: any) {
        if (err.status === 404) return text(`Not found: ${args.path}`);
        throw err;
      }
    },

    async get_files(args: z.infer<typeof toolSchemas.get_files>) {
      const ref = args.ref ?? 'HEAD';
      const filterPaths = args.paths ? new Set(args.paths) : null;

      const tarballRes = await octokit.request('GET /repos/{owner}/{repo}/tarball/{ref}', {
        owner: args.owner,
        repo: args.repo,
        ref,
        headers: { accept: 'application/vnd.github.v3+json' },
        request: { parseSuccessResponseBody: false },
      });

      const response = tarballRes.data as unknown as Response;
      const arrayBuffer = await response.arrayBuffer();
      const tarballBuffer = Buffer.from(arrayBuffer);

      const files: { path: string; size: number; content: string }[] = [];

      await new Promise<void>((resolve, reject) => {
        const extractor = tarExtract();

        extractor.on('entry', (header, stream, next) => {
          if (header.type !== 'file') {
            stream.resume();
            next();
            return;
          }

          const parts = header.name.split('/');
          const repoPath = parts.slice(1).join('/');

          if (filterPaths && !filterPaths.has(repoPath)) {
            stream.resume();
            next();
            return;
          }

          const chunks: Buffer[] = [];
          stream.on('data', (chunk: Buffer) => chunks.push(chunk));
          stream.on('end', () => {
            const buf = Buffer.concat(chunks);
            files.push({
              path: repoPath,
              size: buf.length,
              content: buf.toString('utf-8'),
            });
            next();
          });
          stream.on('error', next);
        });

        extractor.on('finish', resolve);
        extractor.on('error', reject);

        const gunzip = createGunzip();
        gunzip.on('error', reject);

        Readable.from(tarballBuffer).pipe(gunzip).pipe(extractor);
      });

      const result: Record<string, unknown> = {
        ref,
        total_files: files.length,
        total_size: files.reduce((sum, f) => sum + f.size, 0),
        files,
      };

      if (filterPaths) {
        const missing = args.paths!.filter((p) => !files.find((f) => f.path === p));
        if (missing.length > 0) result.missing = missing;
      }

      return json(result);
    },

    async push_files(args: z.infer<typeof toolSchemas.push_files>) {
      const refPath = `heads/${args.branch}`;
      const refRes = await octokit.rest.git.getRef({
        owner: args.owner,
        repo: args.repo,
        ref: refPath,
      });
      const baseCommitSha = refRes.data.object.sha;

      const baseCommit = await octokit.rest.git.getCommit({
        owner: args.owner,
        repo: args.repo,
        commit_sha: baseCommitSha,
      });
      const baseTreeSha = baseCommit.data.tree.sha;

      const blobs = await Promise.all(
        args.files.map(async (f) => {
          const blob = await octokit.rest.git.createBlob({
            owner: args.owner,
            repo: args.repo,
            content: f.content,
            encoding: 'utf-8',
          });
          return {
            path: f.path,
            mode: '100644' as const,
            type: 'blob' as const,
            sha: blob.data.sha,
          };
        }),
      );

      const newTree = await octokit.rest.git.createTree({
        owner: args.owner,
        repo: args.repo,
        base_tree: baseTreeSha,
        tree: blobs,
      });

      const newCommit = await octokit.rest.git.createCommit({
        owner: args.owner,
        repo: args.repo,
        message: args.message,
        tree: newTree.data.sha,
        parents: [baseCommitSha],
      });

      await octokit.rest.git.updateRef({
        owner: args.owner,
        repo: args.repo,
        ref: refPath,
        sha: newCommit.data.sha,
      });

      return json({
        commit: newCommit.data.sha,
        message: args.message,
        branch: args.branch,
        files_changed: args.files.length,
        files: args.files.map((f) => f.path),
      });
    },

    async list_branches(args: z.infer<typeof toolSchemas.list_branches>) {
      const res = await octokit.rest.repos.listBranches({
        owner: args.owner,
        repo: args.repo,
        per_page: args.per_page,
        page: args.page,
      });

      const branches = res.data.map((b) => ({
        name: b.name,
        sha: b.commit.sha,
        protected: b.protected,
      }));

      return json({ total: branches.length, branches });
    },

    async list_commits(args: z.infer<typeof toolSchemas.list_commits>) {
      const res = await octokit.rest.repos.listCommits({
        owner: args.owner,
        repo: args.repo,
        sha: args.sha,
        path: args.path,
        per_page: args.per_page,
        page: args.page,
      });

      const commits = res.data.map((c) => ({
        sha: c.sha,
        message: c.commit.message,
        author: c.commit.author?.name ?? c.author?.login ?? 'unknown',
        date: c.commit.author?.date,
      }));

      return json({ total: commits.length, commits });
    },

    async get_commit(args: z.infer<typeof toolSchemas.get_commit>) {
      try {
        const res = await octokit.rest.repos.getCommit({
          owner: args.owner,
          repo: args.repo,
          ref: args.sha,
        });

        const files = (res.data.files ?? []).map((f) => ({
          filename: f.filename!,
          status: f.status,
          additions: f.additions,
          deletions: f.deletions,
          changes: f.changes,
        }));

        return json({
          sha: res.data.sha,
          message: res.data.commit.message,
          author: res.data.commit.author?.name ?? res.data.author?.login ?? 'unknown',
          date: res.data.commit.author?.date,
          files,
        });
      } catch (err: any) {
        if (err.status === 404) return text(`Not found: ${args.sha}`);
        throw err;
      }
    },

    async compare(args: z.infer<typeof toolSchemas.compare>) {
      const res = await octokit.rest.repos.compareCommits({
        owner: args.owner,
        repo: args.repo,
        base: args.base,
        head: args.head,
      });

      const files = (res.data.files ?? []).map((f) => ({
        filename: f.filename,
        status: f.status,
        additions: f.additions,
        deletions: f.deletions,
        changes: f.changes,
      }));

      return json({
        status: res.data.status,
        ahead_by: res.data.ahead_by,
        behind_by: res.data.behind_by,
        total_commits: res.data.total_commits,
        files,
      });
    },
  };
}
