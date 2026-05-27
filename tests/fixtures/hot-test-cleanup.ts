import { inArray } from 'drizzle-orm';

import { hotCheckpoint, hotItem, hotRun, hotRunEvent, hotSource } from '../../src/config/db/schema';
import { db } from '../../src/core/db';

export async function cleanupHotTestArtifacts({
  sourceIds = [],
  runIds = [],
}: {
  sourceIds?: string[];
  runIds?: string[];
}) {
  if (runIds.length > 0) {
    await db().delete(hotRunEvent).where(inArray(hotRunEvent.hotRunId, runIds));
    await db().delete(hotRun).where(inArray(hotRun.id, runIds));
  }

  if (sourceIds.length > 0) {
    await db().delete(hotRunEvent).where(inArray(hotRunEvent.sourceId, sourceIds));
    await db().delete(hotItem).where(inArray(hotItem.sourceId, sourceIds));
    await db().delete(hotCheckpoint).where(inArray(hotCheckpoint.sourceId, sourceIds));
    await db().delete(hotRun).where(inArray(hotRun.sourceId, sourceIds));
    await db().delete(hotSource).where(inArray(hotSource.id, sourceIds));
  }
}
