// Settings shared by the server and the launcher.
import os from 'node:os';
import path from 'node:path';

const wanted = Number(process.env.MERGE_PORT);
export const DEFAULT_PORT = Number.isInteger(wanted) && wanted > 0 && wanted < 65536 ? wanted : 4780;

// Remembers which port the running server chose. Kept in the home folder so every copy finds it.
export const STATE_FILE = process.env.MERGE_STATE || path.join(os.homedir(), '.merge-markdown.json');

// Preferred port, then rarely used ones, then 0 (the system picks any free port).
export const candidatePorts = () => [...new Set([DEFAULT_PORT, 4781, 4782, 4783, 4784, 4785, 47800, 47801, 47802]), 0];
