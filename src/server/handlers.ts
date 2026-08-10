import type { Octokit } from '@octokit/rest';
import { z } from 'zod/v4';
import type { ResolvedPerimeter } from '../config/schema.js';
import { decide } from '../core/decide.js';
import { filterTree, filterCommitFiles } from '../core/filter.js';
import { normalizePath } from '../core/normalize.js';
import { toolSchemas, createToolHandlers } from '../core/tool-handlers.js';

type ToolResult = { content: { type: 'text'; text: string }[] };

function text(value: string): ToolResult {
  return { content: [{ type: 'text' as const, text: value }] };
}

function json(value: unknown): ToolResult {
  return text(JSON.stringify(value, null, 2));
}

/**
 * Create tool handlers that are scoped to a perimeter.
 * - decide() gates every call
 * - Results are filtered through the Core
 */
export function createScopedHandlers(octokit: Octokit, perimeter: ResolvedPerimeter) {
  const rawHandlers = createToolHandlers(octokit);

  return {
    async get_tree(args: z.infer<typeof toolSchemas.get_tree>) {
      const verdict = decide(perimeter, 'get_tree', args as Record<string, unknown>);
      if (verdict.kind === 'invisible') return text('Not found');
      if (verdict.kind === 'deny') return text(`Error: ${verdict.reason}`);

      const result = await rawHandlers.get_tree({
        ...args,
        owner: perimeter.owner,
        repo: perimeter.repoName,
      });

      const parsed = JSON.parse(result.content[0].text);
      const filtered = filterTree(perimeter, parsed.files);

      return json({
        ...parsed,
        files: filtered.files,
        total_files: filtered.total_files,
      });
    },

    async get_file(args: z.infer<typeof toolSchemas.get_file>) {
      const normalizedPath = normalizePath(args.path);
      const callArgs = { ...args, path: normalizedPath ?? args.path };

      const verdict = decide(perimeter, 'get_file', callArgs as Record<string, unknown>);
      if (verdict.kind === 'invisible') return text(`Not found: ${args.path}`);
      if (verdict.kind === 'deny') return text(`Error: ${verdict.reason}`);

      return rawHandlers.get_file({
        ...callArgs,
        owner: perimeter.owner,
        repo: perimeter.repoName,
      });
    },

    async get_files(args: z.infer<typeof toolSchemas.get_files>) {
      const verdict = decide(perimeter, 'get_files', args as Record<string, unknown>);
      if (verdict.kind === 'invisible') return text('Not found');
      if (verdict.kind === 'deny') return text(`Error: ${verdict.reason}`);

      const result = await rawHandlers.get_files({
        ...args,
        owner: perimeter.owner,
        repo: perimeter.repoName,
      });

      const parsed = JSON.parse(result.content[0].text);
      const filtered = filterTree(perimeter, parsed.files.map((f: any) => ({ path: f.path, size: f.size })));
      const filteredPaths = new Set(filtered.files.map((f) => f.path));

      return json({
        ...parsed,
        files: parsed.files.filter((f: any) => filteredPaths.has(f.path)),
        total_files: filtered.total_files,
        total_size: parsed.files
          .filter((f: any) => filteredPaths.has(f.path))
          .reduce((sum: number, f: any) => sum + f.size, 0),
      });
    },

    async push_files(args: z.infer<typeof toolSchemas.push_files>) {
      const verdict = decide(perimeter, 'push_files', args as Record<string, unknown>);
      if (verdict.kind === 'invisible') return text('Not found');
      if (verdict.kind === 'deny') return text(`Error: ${verdict.reason}`);

      return rawHandlers.push_files({
        ...args,
        owner: perimeter.owner,
        repo: perimeter.repoName,
      });
    },

    async list_branches(args: z.infer<typeof toolSchemas.list_branches>) {
      const verdict = decide(perimeter, 'list_branches', args as Record<string, unknown>);
      if (verdict.kind === 'invisible') return text('Not found');
      if (verdict.kind === 'deny') return text(`Error: ${verdict.reason}`);

      return rawHandlers.list_branches({
        ...args,
        owner: perimeter.owner,
        repo: perimeter.repoName,
      });
    },

    async list_commits(args: z.infer<typeof toolSchemas.list_commits>) {
      const verdict = decide(perimeter, 'list_commits', args as Record<string, unknown>);
      if (verdict.kind === 'invisible') return text('Not found');
      if (verdict.kind === 'deny') return text(`Error: ${verdict.reason}`);

      return rawHandlers.list_commits({
        ...args,
        owner: perimeter.owner,
        repo: perimeter.repoName,
      });
    },

    async compare(args: z.infer<typeof toolSchemas.compare>) {
      const verdict = decide(perimeter, 'compare', args as Record<string, unknown>);
      if (verdict.kind === 'invisible') return text('Not found');
      if (verdict.kind === 'deny') return text(`Error: ${verdict.reason}`);

      const result = await rawHandlers.compare({
        ...args,
        owner: perimeter.owner,
        repo: perimeter.repoName,
      });

      const parsed = JSON.parse(result.content[0].text);
      const filtered = filterCommitFiles(perimeter, parsed.files);

      return json({
        ...parsed,
        files: filtered.files,
        omitted_count: filtered.omitted_count,
      });
    },
  };
}
