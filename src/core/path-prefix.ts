/**
 * Derive GitHub `listCommits` path prefixes from perimeter read globs.
 * `infra/**` → `infra`; `infra/aws/*.tf` → `infra/aws`.
 * Globs with no static prefix (`**`, `*.md`) yield nothing.
 */
export function pathPrefixesFromRead(read: string[]): string[] {
  const prefixes = new Set<string>();
  for (const glob of read) {
    const prefix = staticPrefix(glob);
    if (prefix) prefixes.add(prefix);
  }
  return [...prefixes].sort();
}

function staticPrefix(glob: string): string | null {
  const cleaned = glob.replace(/\\/g, '/').replace(/^\/+/, '');
  const wildcardAt = cleaned.search(/[*?[{]/);
  const before = wildcardAt === -1 ? cleaned : cleaned.slice(0, wildcardAt);
  const prefix = before.replace(/\/+$/, '');
  return prefix.length > 0 ? prefix : null;
}
