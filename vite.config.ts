import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

function readGit(cmd: string): string {
  try {
    return execSync(cmd, { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  } catch {
    return '';
  }
}

function getBuildInfo() {
  let version = '1.0.0';
  try {
    const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
      version?: string;
    };
    if (pkg.version) version = pkg.version;
  } catch {
    // ignore
  }

  const gitCount = readGit('git rev-list --count HEAD');
  const buildNumber =
    (gitCount && Number(gitCount) > 1 ? gitCount : '') ||
    process.env.GITHUB_RUN_NUMBER ||
    gitCount ||
    'dev';

  const commit =
    readGit('git rev-parse --short HEAD') ||
    (process.env.GITHUB_SHA ? process.env.GITHUB_SHA.slice(0, 7) : 'local');

  const buildDate = new Date().toISOString().slice(0, 10);

  return { version, buildNumber, commit, buildDate };
}

const buildInfo = getBuildInfo();

export default defineConfig({
  base: './',
  plugins: [react()],
  define: {
    __APP_VERSION__: JSON.stringify(buildInfo.version),
    __BUILD_NUMBER__: JSON.stringify(buildInfo.buildNumber),
    __BUILD_COMMIT__: JSON.stringify(buildInfo.commit),
    __BUILD_DATE__: JSON.stringify(buildInfo.buildDate),
  },
  optimizeDeps: {
    exclude: ['manifold-3d'],
  },
  assetsInclude: ['**/*.wasm', '**/*.ttf'],
  server: {
    port: 5173,
  },
});
