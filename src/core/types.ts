export type ToolVerb = 'read' | 'write';

export interface ToolDef {
  name: string;
  verb: ToolVerb;
  description: string;
}
