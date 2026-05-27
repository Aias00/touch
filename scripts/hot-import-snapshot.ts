#!/usr/bin/env node

import { importDefaultHotFeedSnapshot } from '@/shared/services/hot-feed-store';

async function main() {
  const result = await importDefaultHotFeedSnapshot();

  const action = result.skipped ? 'Skipped hot snapshot import' : 'Imported hot snapshot items';
  console.log(
    `${action}: total=${result.total} inserted=${result.inserted} updated=${result.updated}`
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
