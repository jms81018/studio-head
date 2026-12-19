// Desktop with hot reload: starts the Vite dev server, then opens Electron pointed at it.
import { spawn } from 'node:child_process';
import { createServer } from 'vite';

const server = await createServer({ configFile: 'vite.config.ts' });
await server.listen();
const url = server.resolvedUrls.local[0];
const args = ['.', ...(process.getuid?.() === 0 ? ['--no-sandbox'] : [])];
const child = spawn(process.platform === 'win32' ? 'npx.cmd' : 'npx', ['electron', ...args], {
  stdio: 'inherit', env: { ...process.env, STUDIO_HEAD_DEV_URL: url }, shell: process.platform === 'win32',
});
child.on('exit', async (code) => { await server.close(); process.exit(code ?? 0); });
