#!/usr/bin/env node

import { existsSync } from 'node:fs';
import { spawn } from 'node:child_process';
import type { Readable } from 'node:stream';

type ManagedProcess = {
  name: string;
  command: string;
  args: string[];
  child?: ReturnType<typeof spawn>;
};

function resolveWebPort() {
  const explicitPort = Number.parseInt(process.env.PORT || '', 10);
  if (Number.isFinite(explicitPort) && explicitPort > 0) {
    return String(explicitPort);
  }

  const appUrl = process.env.NEXT_PUBLIC_APP_URL || '';
  try {
    const port = new URL(appUrl).port;
    if (port) {
      return port;
    }
  } catch {
    // ignore invalid URL and fall back
  }

  return '3000';
}

const managedProcesses: ManagedProcess[] = [
  {
    name: 'web',
    command: 'pnpm',
    args: ['start', '-p', resolveWebPort()],
  },
  {
    name: 'worker',
    command: 'pnpm',
    args: ['wechat-export:worker'],
  },
  {
    name: 'hot-worker',
    command: 'pnpm',
    args: ['hot:worker'],
  },
];

let shuttingDown = false;

function prefixOutput(name: string, chunk: Buffer) {
  const text = chunk.toString();
  for (const line of text.split(/\r?\n/)) {
    if (!line) {
      continue;
    }
    console.log(`[${name}] ${line}`);
  }
}

function attachStream(name: string, stream: Readable | null) {
  if (!stream) {
    return;
  }

  stream.on('data', (chunk: Buffer) => prefixOutput(name, chunk));
}

function stopAll(signal: NodeJS.Signals = 'SIGTERM') {
  if (shuttingDown) {
    return;
  }

  shuttingDown = true;
  for (const processInfo of managedProcesses) {
    if (processInfo.child && !processInfo.child.killed) {
      processInfo.child.kill(signal);
    }
  }
}

function ensureProductionBuildExists() {
  if (existsSync('.next/BUILD_ID')) {
    return;
  }

  console.error(
    '[start] production build not found. Run `pnpm build` before `pnpm wechat-export:start`.'
  );
  process.exit(1);
}

async function main() {
  ensureProductionBuildExists();

  for (const processInfo of managedProcesses) {
    const child = spawn(processInfo.command, processInfo.args, {
      cwd: process.cwd(),
      env: process.env,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    processInfo.child = child;

    attachStream(processInfo.name, child.stdout);
    attachStream(processInfo.name, child.stderr);

    child.on('exit', (code, signal) => {
      if (shuttingDown) {
        return;
      }

      if (signal) {
        console.error(`[${processInfo.name}] exited via signal ${signal}`);
      } else {
        console.error(`[${processInfo.name}] exited with code ${code ?? 0}`);
      }
      stopAll();
      process.exit(code ?? 0);
    });
  }

  process.on('SIGINT', () => {
    stopAll('SIGINT');
    process.exit(130);
  });

  process.on('SIGTERM', () => {
    stopAll('SIGTERM');
    process.exit(143);
  });
}

void main();
