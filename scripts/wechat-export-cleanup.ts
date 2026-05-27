#!/usr/bin/env node
import { cleanupExpiredWechatArtifacts } from '@/shared/services/wechat/artifacts';

async function main() {
  const cleanedArtifactIds = await cleanupExpiredWechatArtifacts({});
  console.log(
    `[wechat-export-cleanup] cleaned ${cleanedArtifactIds.length} artifacts`
  );
}

main().catch((error) => {
  console.error('[wechat-export-cleanup] fatal error', error);
  process.exit(1);
});
