#!/usr/bin/env node
import { runNextWechatExportTask } from '@/shared/services/wechat/worker';

async function main() {
  const once = process.argv.includes('--once');
  const intervalMs = Number.parseInt(
    process.env.WECHAT_EXPORT_WORKER_INTERVAL_MS || '5000',
    10
  );

  do {
    try {
      const taskId = await runNextWechatExportTask();
      if (taskId) {
        console.log(`[wechat-export-worker] processed task ${taskId}`);
      } else {
        console.log('[wechat-export-worker] no queued task');
      }
    } catch (error) {
      console.error('[wechat-export-worker] task run failed', error);
    }

    if (once) {
      break;
    }

    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  } while (true);
}

main().catch((error) => {
  console.error('[wechat-export-worker] fatal error', error);
  process.exit(1);
});
