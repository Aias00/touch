import { findHotSourceById } from '@/shared/models/hot_source';
import { getHotRuns, type HotRun } from '@/shared/models/hot_run';
import { getHotRunEventsBySourceId } from '@/shared/models/hot_run_event';

type HotSourceAuditRun = {
  hotRunId: string;
  startedAt: HotRun['startedAt'];
  finishedAt: HotRun['finishedAt'];
  triggerType: HotRun['triggerType'];
  sourceResult: Record<string, any>;
  importSummary: Record<string, any>;
};

function parseSummaryJson(summaryJson: string | null) {
  if (!summaryJson) {
    return {};
  }

  try {
    return JSON.parse(summaryJson);
  } catch {
    return {};
  }
}

function extractSourceResult(run: HotRun, sourceId: string) {
  const summary = parseSummaryJson(run.summaryJson);
  const trigger = summary?.backendTrigger;
  if (!trigger || !Array.isArray(trigger.results)) {
    return null;
  }

  const result = trigger.results.find(
    (item: { sourceId?: string }) => item.sourceId === sourceId
  );
  if (!result) {
    return null;
  }

  return {
    hotRunId: run.id,
    startedAt: run.startedAt,
    finishedAt: run.finishedAt,
    triggerType: run.triggerType,
    sourceResult: result,
    importSummary: summary,
  } satisfies HotSourceAuditRun;
}

export async function getHotSourceAudit({
  sourceId,
  limit = 20,
}: {
  sourceId: string;
  limit?: number;
}) {
  const source = await findHotSourceById(sourceId);
  const allRuns = await getHotRuns({ limit: Math.max(limit * 5, 100) });
  const recentRuns = allRuns
    .map((run: HotRun) => extractSourceResult(run, sourceId))
    .filter(
      (item: HotSourceAuditRun | null): item is HotSourceAuditRun =>
        item !== null
    )
    .slice(0, limit);

  const totalRuns = recentRuns.length;
  const succeededRuns = recentRuns.filter(
    (item: HotSourceAuditRun) => item.sourceResult?.ok === true
  ).length;
  const failedRuns = recentRuns.filter(
    (item: HotSourceAuditRun) => item.sourceResult?.ok === false
  ).length;
  const successRate =
    totalRuns > 0 ? Math.round((succeededRuns / totalRuns) * 100) : 0;

  const errorBuckets = new Map<string, number>();
  for (const run of recentRuns) {
    if (run?.sourceResult?.ok === false) {
      const label =
        String(run.sourceResult.error || '').trim() ||
        String(run.sourceResult.status || '').trim() ||
        'unknown';
      errorBuckets.set(label, (errorBuckets.get(label) || 0) + 1);
    }
  }

  const errorDistribution = [...errorBuckets.entries()]
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));

  const recentEvents = await getHotRunEventsBySourceId({
    sourceId,
    limit: 200,
  });

  return {
    source,
    recentRuns,
    recentEvents,
    totalRuns,
    succeededRuns,
    failedRuns,
    successRate,
    errorDistribution,
  };
}
