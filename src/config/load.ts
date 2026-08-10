import { readFileSync, existsSync } from 'node:fs';
import { parse as parseYaml } from 'yaml';
import { configSchema, resolvePerimeter, type AppConfig, type ResolvedPerimeter } from './schema.js';

export function loadConfig(path: string): { config: AppConfig; perimeters: Map<string, ResolvedPerimeter> } {
  if (!existsSync(path)) {
    const config = configSchema.parse({});
    return { config, perimeters: new Map() };
  }

  const raw = readFileSync(path, 'utf-8');
  const parsed = parseYaml(raw);
  const config = configSchema.parse(parsed);

  const perimeters = new Map<string, ResolvedPerimeter>();
  for (const [id, pConfig] of Object.entries(config.perimeters)) {
    perimeters.set(id, resolvePerimeter(id, pConfig));
  }

  return { config, perimeters };
}
