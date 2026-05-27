#!/usr/bin/env node

import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const repoRoot = resolve(__dirname, '..');
const helperDir = resolve(repoRoot, 'tools/wxdown-service');
const requirementsFile = join(helperDir, 'requirements.txt');
const installStampFile = join(helperDir, '.venv', '.requirements.sha256');
const isWindows = process.platform === 'win32';
const venvPython = isWindows
  ? join(helperDir, '.venv', 'Scripts', 'python.exe')
  : join(helperDir, '.venv', 'bin', 'python');
const forwardedArgs =
  process.argv[2] === '--' ? process.argv.slice(3) : process.argv.slice(2);

function runCommand(command: string, args: string[], cwd = repoRoot) {
  const result = spawnSync(command, args, {
    cwd,
    stdio: 'inherit',
    env: process.env,
  });

  if (result.status !== 0) {
    process.exit(result.status || 1);
  }
}

function computeFileHash(filePath: string) {
  const content = readFileSync(filePath);
  return createHash('sha256').update(content).digest('hex');
}

function sanitizeEnv() {
  const env = { ...process.env };
  delete env.HTTP_PROXY;
  delete env.HTTPS_PROXY;
  delete env.ALL_PROXY;
  delete env.http_proxy;
  delete env.https_proxy;
  delete env.all_proxy;
  return env;
}

function ensureUvAvailable() {
  const result = spawnSync('uv', ['--version'], {
    cwd: repoRoot,
    stdio: 'ignore',
    env: process.env,
  });
  if (result.status !== 0) {
    console.error('uv is required to launch the bundled wxdown-service.');
    process.exit(result.status || 1);
  }
}

function ensureHelperInstalled() {
  ensureUvAvailable();

  const pythonVersion = process.env.WXDOWN_PYTHON_VERSION || '3.12';
  if (!existsSync(venvPython)) {
    runCommand('uv', ['python', 'install', pythonVersion], repoRoot);
    runCommand(
      'uv',
      ['venv', '--allow-existing', '--managed-python', '--python', pythonVersion, '.venv'],
      helperDir
    );
  }

  const currentRequirementsHash = computeFileHash(requirementsFile);
  const installedRequirementsHash = existsSync(installStampFile)
    ? readFileSync(installStampFile, 'utf8').trim()
    : '';

  if (currentRequirementsHash !== installedRequirementsHash) {
    runCommand(
      'uv',
      ['pip', 'install', '--python', venvPython, '-r', requirementsFile],
      helperDir
    );
    writeFileSync(installStampFile, `${currentRequirementsHash}\n`, 'utf8');
  }
}

function launchHelper() {
  ensureHelperInstalled();

  const child = spawn(venvPython, ['main.py', ...forwardedArgs], {
    cwd: helperDir,
    stdio: 'inherit',
    env: sanitizeEnv(),
  });

  const shutdown = (signal: NodeJS.Signals) => {
    if (!child.killed) {
      child.kill(signal);
    }
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));

  child.on('exit', (code, signal) => {
    if (signal) {
      process.kill(process.pid, signal);
      return;
    }
    process.exit(code ?? 0);
  });
}

launchHelper();
