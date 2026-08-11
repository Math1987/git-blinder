import type { PerimeterConfig, ResolvedPerimeter } from '../config/schema.js';
import { resolvePerimeter } from '../config/schema.js';

const PERIMETER_ID_RE = /^[a-z0-9][a-z0-9-]*[a-z0-9]$|^[a-z0-9]$/;

/** Reserved for the unfiltered operator MCP endpoint `/mcp/root`. */
export const RESERVED_PERIMETER_IDS = new Set(['root']);

export class ReservedPerimeterIdError extends Error {
  constructor(id: string) {
    super(`Perimeter id "${id}" is reserved`);
    this.name = 'ReservedPerimeterIdError';
  }
}

export class PerimeterAlreadyExistsError extends Error {
  constructor(id: string) {
    super(`Perimeter "${id}" already exists`);
    this.name = 'PerimeterAlreadyExistsError';
  }
}

export class PerimeterNotFoundError extends Error {
  constructor(id: string) {
    super(`Perimeter "${id}" not found`);
    this.name = 'PerimeterNotFoundError';
  }
}

export class InvalidPerimeterIdError extends Error {
  constructor(id: string) {
    super(`Invalid perimeter id "${id}" (use lowercase a-z, 0-9, hyphens)`);
    this.name = 'InvalidPerimeterIdError';
  }
}

export class BranchAlreadyAllowedError extends Error {
  constructor(id: string, branch: string) {
    super(`Branch "${branch}" is already allowed on perimeter "${id}"`);
    this.name = 'BranchAlreadyAllowedError';
  }
}

export class BranchNotAllowedError extends Error {
  constructor(id: string, branch: string) {
    super(`Branch "${branch}" is not on perimeter "${id}"`);
    this.name = 'BranchNotAllowedError';
  }
}

export class CannotRemoveDefaultBranchError extends Error {
  constructor(id: string, branch: string) {
    super(`Cannot remove default branch "${branch}" from perimeter "${id}"`);
    this.name = 'CannotRemoveDefaultBranchError';
  }
}

/**
 * In-memory perimeter store. Mutable at runtime so the operator can
 * create/list/show without restarting (MCP route binding may follow).
 */
export class PerimeterRegistry {
  private readonly store = new Map<string, ResolvedPerimeter>();

  constructor(initial: Iterable<[string, ResolvedPerimeter]> = []) {
    for (const [id, perimeter] of initial) {
      this.store.set(id, perimeter);
    }
  }

  create(id: string, config: PerimeterConfig, defaultBranch?: string): ResolvedPerimeter {
    if (!PERIMETER_ID_RE.test(id)) {
      throw new InvalidPerimeterIdError(id);
    }
    if (RESERVED_PERIMETER_IDS.has(id)) {
      throw new ReservedPerimeterIdError(id);
    }
    if (this.store.has(id)) {
      throw new PerimeterAlreadyExistsError(id);
    }
    const perimeter = resolvePerimeter(id, {
      ...config,
      default_branch: defaultBranch ?? config.default_branch,
      branches: defaultBranch ? [defaultBranch] : config.branches,
    });
    this.store.set(id, perimeter);
    return perimeter;
  }

  get(id: string): ResolvedPerimeter {
    const perimeter = this.store.get(id);
    if (!perimeter) throw new PerimeterNotFoundError(id);
    return perimeter;
  }

  has(id: string): boolean {
    return this.store.has(id);
  }

  list(): ResolvedPerimeter[] {
    return Array.from(this.store.values());
  }

  ids(): string[] {
    return Array.from(this.store.keys());
  }

  delete(id: string): void {
    if (!this.store.has(id)) {
      throw new PerimeterNotFoundError(id);
    }
    this.store.delete(id);
  }

  addBranch(id: string, branch: string): ResolvedPerimeter {
    const perimeter = this.get(id);
    if (perimeter.branches.includes(branch)) {
      throw new BranchAlreadyAllowedError(id, branch);
    }
    const updated: ResolvedPerimeter = {
      ...perimeter,
      branches: [...perimeter.branches, branch],
    };
    this.store.set(id, updated);
    return updated;
  }

  removeBranch(id: string, branch: string): ResolvedPerimeter {
    const perimeter = this.get(id);
    if (branch === perimeter.defaultBranch) {
      throw new CannotRemoveDefaultBranchError(id, branch);
    }
    if (!perimeter.branches.includes(branch)) {
      throw new BranchNotAllowedError(id, branch);
    }
    const updated: ResolvedPerimeter = {
      ...perimeter,
      branches: perimeter.branches.filter((b) => b !== branch),
    };
    this.store.set(id, updated);
    return updated;
  }

  toMap(): Map<string, ResolvedPerimeter> {
    return new Map(this.store);
  }
}
