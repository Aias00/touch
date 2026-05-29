#!/usr/bin/env node
import { runNextHotExportTask } from '@/shared/services/hot/worker';

async function main() {
  const once = process.argv.includes('--once');
  const intervalMs = Number.parseInt(
    process.env.HOT_EXPORT_WORKER_INTERVAL_MS || '5000',
    10
  );

  do {
    try {
      const taskId = await runNextHotExportTask();
      if (taskId) {
        console.log(`[hot-export-worker] processed task ${taskId}`);
      } else {
        console.log('[hot-export-worker] no queued task');
      }
    } catch (error) {
      console.error('[hot-export-worker] task run failed', error);
    }

    if (once) {
      break;
    }

    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  } while (true);
}

main().catch((error) => {
  console.error('[hot-export-worker] fatal error', error);
  process.exit(1);
});
