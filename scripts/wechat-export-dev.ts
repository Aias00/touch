#!/usr/bin/env node

import { spawn, spawnSync } from 'node:child_process';
import net from 'node:net';
import tls from 'node:tls';
import type { Readable } from 'node:stream';

type ManagedProcess = {
  name: string;
  command: string;
  args: string[];
  child?: ReturnType<typeof spawn>;
};

function hasListeningPort(port: number) {
  const result = spawnSync(
    process.platform === 'win32' ? 'netstat' : 'lsof',
    process.platform === 'win32'
      ? ['-ano']
      : ['-nP', `-iTCP:${port}`, '-sTCP:LISTEN'],
    {
      cwd: process.cwd(),
      env: process.env,
      stdio: 'pipe',
      encoding: 'utf8',
    }
  );

  if (result.status !== 0) {
    return false;
  }

  const output = result.stdout || '';
  return process.platform === 'win32'
    ? output.includes(`:${port}`) && output.toUpperCase().includes('LISTEN')
    : output.trim().length > 0;
}

const managedProcesses: ManagedProcess[] = [
  {
    name: 'web',
    command: 'pnpm',
    args: ['dev'],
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

async function probeTcpPort(port: number, timeoutMs = 1000) {
  return new Promise<boolean>((resolve) => {
    const socket = net.connect({ host: '127.0.0.1', port });
    const cleanup = (result: boolean) => {
      socket.removeAllListeners();
      socket.destroy();
      resolve(result);
    };

    socket.setTimeout(timeoutMs);
    socket.once('connect', () => cleanup(true));
    socket.once('timeout', () => cleanup(false));
    socket.once('error', () => cleanup(false));
  });
}

async function probeWxdownTls(port: number, timeoutMs = 1500) {
  return new Promise<boolean>((resolve) => {
    const socket = tls.connect({
      host: '127.0.0.1',
      port,
      servername: 'localhost',
      rejectUnauthorized: false,
    });

    const cleanup = (result: boolean) => {
      socket.removeAllListeners();
      socket.destroy();
      resolve(result);
    };

    socket.setTimeout(timeoutMs);
    socket.once('secureConnect', () => {
      const subject = socket.getPeerCertificate()?.subject;
      cleanup(subject?.CN === 'wxdown-service' || subject?.O === 'wxdown-service');
    });
    socket.once('timeout', () => cleanup(false));
    socket.once('error', () => cleanup(false));
  });
}

async function getWxdownServiceState() {
  const [proxyHealthy, websocketHealthy] = await Promise.all([
    probeTcpPort(65000),
    probeWxdownTls(65001),
  ]);

  return {
    healthy: proxyHealthy && websocketHealthy,
    portsOccupied: hasListeningPort(65000) || hasListeningPort(65001),
  };
}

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

async function main() {
  const wxdownState = await getWxdownServiceState();
  if (wxdownState.healthy) {
    console.log('[wxdown] reusing healthy wxdown-service on 65000/65001');
  } else if (wxdownState.portsOccupied) {
    console.error(
      '[wxdown] ports 65000/65001 are already occupied but the helper is not healthy. Stop the stale process or free the ports before retrying.'
    );
    process.exit(1);
  } else {
    managedProcesses.push({
      name: 'wxdown',
      command: 'pnpm',
      args: ['wechat-export:wxdown'],
    });
  }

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
