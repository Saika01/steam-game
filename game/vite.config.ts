import { appendFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

const LOG_DIR = join(dirname(fileURLToPath(import.meta.url)), 'logs');

/**
 * Журнал игры. Работает только при запуске через `npm run dev`:
 * игра шлёт каждое действие на /__journal, а сервер дописывает его строкой в logs/<сеанс>.jsonl.
 */
function journal(): Plugin {
  return {
    name: 'chai-journal',
    configureServer(server) {
      server.middlewares.use('/__journal', (req, res) => {
        if (req.method !== 'POST') {
          res.statusCode = 405;
          return res.end();
        }
        let body = '';
        req.on('data', (chunk) => (body += chunk));
        req.on('end', () => {
          try {
            const entries: Array<{ session?: unknown }> = [JSON.parse(body)].flat();
            mkdirSync(LOG_DIR, { recursive: true });
            for (const entry of entries) {
              const session = String(entry.session ?? 'unknown').replace(/[^\w-]/g, '');
              appendFileSync(join(LOG_DIR, `${session || 'unknown'}.jsonl`), JSON.stringify(entry) + '\n', 'utf8');
            }
            res.statusCode = 204;
          } catch {
            res.statusCode = 400;
          }
          res.end();
        });
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), journal()],
  server: { port: 5173, strictPort: true },
});
