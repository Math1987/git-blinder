import type { PerimeterConfig, ResolvedPerimeter } from '../config/schema.js';
import { resolvePerimeter } from '../config/schema.js';

const PERIMETER_ID_RE = /^[a-z0-9][a-z0-9-]*[a-z0-9]$|^[a-z0-9]$/;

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

  create(id: string, config: PerimeterConfig): ResolvedPerimeter {
    if (!PERIMETER_ID_RE.test(id)) {
      throw new InvalidPerimeterIdError(id);
    }
    if (this.store.has(id)) {
      throw new PerimeterAlreadyExistsError(id);
    }
    const perimeter = resolvePerimeter(id, config);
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

  toMap(): Map<string, ResolvedPerimeter> {
    return new Map(this.store);
  }
}
