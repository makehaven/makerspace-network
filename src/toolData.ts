import machinesJson from '../data/machines.json';
import type { Machine, Profile } from '../functions/src/toolLogic';

// Separate from data.ts so the directory's first load does not carry every tool.
const toolModules = import.meta.glob<Profile>('../data/tools/*.json', { eager: true, import: 'default' });
/** Tool profiles by host id: the network's copies. The MCP server also reads hosts' live files. */
export const TOOL_PROFILES: Record<string, Profile> = Object.fromEntries(Object.values(toolModules).map((p) => [p.host, p]));

export const MACHINES = machinesJson.machines as Machine[];
