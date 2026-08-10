/**
 * Path normalization — 7 steps to a canonical form.
 * Returns null if the path is invalid or tries to escape.
 */
export function normalizePath(raw: string): string | null {
  // 1. Decode percent-encoded segments
  let path: string;
  try {
    path = decodeURIComponent(raw);
  } catch {
    return null;
  }

  // 2. Replace backslashes with forward slashes
  path = path.replace(/\\/g, '/');

  // 3. Collapse multiple slashes
  path = path.replace(/\/+/g, '/');

  // 4. Strip leading slash
  if (path.startsWith('/')) {
    path = path.slice(1);
  }

  // 5. Strip trailing slash
  if (path.endsWith('/') && path.length > 1) {
    path = path.slice(0, -1);
  }

  // 6. Resolve . and .. segments, reject if escapes root
  const parts: string[] = [];
  for (const segment of path.split('/')) {
    if (segment === '.' || segment === '') continue;
    if (segment === '..') {
      if (parts.length === 0) return null;
      parts.pop();
    } else {
      parts.push(segment);
    }
  }

  // 7. Reject empty result
  const result = parts.join('/');
  if (result.length === 0) return null;

  return result;
}
