// Runner unico para dev, build, preview e typecheck.
//
// Problema: o cmd.exe do Windows nao aceita caminhos UNC (\\servidor\pasta) como
// diretorio atual. Com isso, o npm roda o Vite em C:\Windows e o servidor responde 404,
// e o esbuild/Vite nao resolve dependencias a partir do caminho UNC.
//
// Solucao: se o projeto estiver em UNC no Windows, este script se reexecuta dentro de
// "pushd" (que mapeia o caminho para uma letra de unidade temporaria, igual ao
// iniciar.bat). Assim tudo funciona sem precisar mapear a unidade manualmente.
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer, build, preview } from 'vite';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const MODE_BY_SCRIPT = {
  start: 'dev',
  dev: 'dev',
  build: 'build',
  preview: 'preview',
  typecheck: 'typecheck',
  'typecheck:tests': 'typecheck:tests',
  test: 'test',
  'test:watch': 'test:watch',
  'test:coverage': 'test:coverage',
};
const mode = MODE_BY_SCRIPT[process.env.npm_lifecycle_event] ?? process.argv[2] ?? 'dev';

// Argumentos extras (ex.: `npm run test -- tests/game`) repassados ao Vitest.
// Via `node -e` os extras comecam em argv[1]; via `node scripts/vite-run.mjs <modo> ...` em argv[3].
const extraArgs = process.env.TUNE_EXTRA_ARGS
  ? JSON.parse(process.env.TUNE_EXTRA_ARGS)
  : process.env.npm_lifecycle_event
    ? process.argv.slice(1)
    : process.argv.slice(3);

const isUncPath = projectRoot.startsWith('\\\\');
if (process.platform === 'win32' && isUncPath && !process.env.TUNE_DRIVE_MAPPED) {
  const innerCommand = `pushd "${projectRoot}" && node scripts\\vite-run.mjs ${mode}`;
  const result = spawnSync('cmd.exe', ['/d', '/s', '/c', `"${innerCommand}"`], {
    stdio: 'inherit',
    windowsVerbatimArguments: true,
    env: {
      ...process.env,
      TUNE_DRIVE_MAPPED: '1',
      TUNE_EXTRA_ARGS: JSON.stringify(extraArgs),
    },
  });
  process.exit(result.status ?? 1);
}

process.chdir(projectRoot);
const configFile = path.join(projectRoot, 'vite.config.ts');

function runTypecheck() {
  const tscBin = path.join(projectRoot, 'node_modules', 'typescript', 'bin', 'tsc');
  const result = spawnSync(process.execPath, [tscBin, '--noEmit'], {
    stdio: 'inherit',
    cwd: projectRoot,
  });
  return result.status ?? 1;
}

function runNodeBin(relativeBin, args) {
  const bin = path.join(projectRoot, 'node_modules', ...relativeBin);
  const result = spawnSync(process.execPath, [bin, ...args], { stdio: 'inherit', cwd: projectRoot });
  return result.status ?? 1;
}

if (mode === 'typecheck') {
  process.exit(runTypecheck());
}

if (mode === 'typecheck:tests') {
  process.exit(runNodeBin(['typescript', 'bin', 'tsc'], ['--noEmit', '-p', 'tests/tsconfig.json']));
}

if (mode === 'test' || mode === 'test:watch' || mode === 'test:coverage') {
  const vitestArgs = mode === 'test:watch' ? [] : ['run'];
  if (mode === 'test:coverage') vitestArgs.push('--coverage');
  process.exit(runNodeBin(['vitest', 'vitest.mjs'], [...vitestArgs, ...extraArgs]));
}

if (mode === 'build') {
  const typeStatus = runTypecheck();
  if (typeStatus !== 0) process.exit(typeStatus);
  await build({ root: projectRoot, configFile });
  process.exit(0);
}

if (mode === 'preview') {
  const server = await preview({
    root: projectRoot,
    configFile,
    preview: { open: process.env.TUNE_NO_OPEN !== '1' },
  });
  server.printUrls();
} else {
  const server = await createServer({
    root: projectRoot,
    configFile,
    server: {
      port: Number(process.env.PORT) || 5173,
      open: process.env.TUNE_NO_OPEN !== '1',
    },
  });
  await server.listen();
  server.printUrls();
}
