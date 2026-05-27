export type WechatAccountSyncStatus =
  | 'idle'
  | 'running'
  | 'cooldown'
  | 'completed'
  | 'failed';

export interface WechatAccountSyncProgress {
  userId: string;
  fakeid: string;
  status: WechatAccountSyncStatus;
  totalCount: number;
  processedCount: number;
  syncedCount: number;
  progressPercent: number;
  errorMessage: string;
  updatedAt: string;
}

const wechatAccountSyncProgressStore = new Map<string, WechatAccountSyncProgress>();

function getWechatAccountSyncProgressKey(userId: string, fakeid: string) {
  return `${userId}:${fakeid}`;
}

function buildSyncProgress({
  userId,
  fakeid,
  status,
  totalCount = 0,
  processedCount = 0,
  syncedCount = 0,
  errorMessage = '',
}: {
  userId: string;
  fakeid: string;
  status: WechatAccountSyncStatus;
  totalCount?: number;
  processedCount?: number;
  syncedCount?: number;
  errorMessage?: string;
}) {
  const safeTotalCount = Math.max(0, totalCount);
  const safeProcessedCount = Math.max(0, processedCount);
  const progressPercent =
    safeTotalCount > 0
      ? Math.min(100, Math.round((safeProcessedCount / safeTotalCount) * 100))
      : status === 'completed'
        ? 100
        : 0;

  return {
    userId,
    fakeid,
    status,
    totalCount: safeTotalCount,
    processedCount: safeProcessedCount,
    syncedCount: Math.max(0, syncedCount),
    progressPercent,
    errorMessage,
    updatedAt: new Date().toISOString(),
  } satisfies WechatAccountSyncProgress;
}

export function startWechatAccountSyncProgress({
  userId,
  fakeid,
  totalCount = 0,
  processedCount = 0,
  syncedCount = 0,
}: {
  userId: string;
  fakeid: string;
  totalCount?: number;
  processedCount?: number;
  syncedCount?: number;
}) {
  const progress = buildSyncProgress({
    userId,
    fakeid,
    status: 'running',
    totalCount,
    processedCount,
    syncedCount,
  });
  wechatAccountSyncProgressStore.set(
    getWechatAccountSyncProgressKey(userId, fakeid),
    progress
  );

  return progress;
}

export function updateWechatAccountSyncProgress({
  userId,
  fakeid,
  totalCount,
  processedCount,
  syncedCount,
  status = 'running',
  errorMessage = '',
}: {
  userId: string;
  fakeid: string;
  totalCount: number;
  processedCount: number;
  syncedCount: number;
  status?: WechatAccountSyncStatus;
  errorMessage?: string;
}) {
  const progress = buildSyncProgress({
    userId,
    fakeid,
    status,
    totalCount,
    processedCount,
    syncedCount,
    errorMessage,
  });
  wechatAccountSyncProgressStore.set(
    getWechatAccountSyncProgressKey(userId, fakeid),
    progress
  );

  return progress;
}

export function completeWechatAccountSyncProgress({
  userId,
  fakeid,
  totalCount,
  processedCount,
  syncedCount,
}: {
  userId: string;
  fakeid: string;
  totalCount: number;
  processedCount: number;
  syncedCount: number;
}) {
  const progress = buildSyncProgress({
    userId,
    fakeid,
    status: 'completed',
    totalCount,
    processedCount,
    syncedCount,
  });
  wechatAccountSyncProgressStore.set(
    getWechatAccountSyncProgressKey(userId, fakeid),
    progress
  );

  return progress;
}

export function failWechatAccountSyncProgress({
  userId,
  fakeid,
  errorMessage,
}: {
  userId: string;
  fakeid: string;
  errorMessage: string;
}) {
  const existingProgress = getWechatAccountSyncProgress(userId, fakeid);
  const progress = buildSyncProgress({
    userId,
    fakeid,
    status: 'failed',
    totalCount: existingProgress?.totalCount || 0,
    processedCount: existingProgress?.processedCount || 0,
    syncedCount: existingProgress?.syncedCount || 0,
    errorMessage,
  });
  wechatAccountSyncProgressStore.set(
    getWechatAccountSyncProgressKey(userId, fakeid),
    progress
  );

  return progress;
}

export function getWechatAccountSyncProgress(userId: string, fakeid: string) {
  return (
    wechatAccountSyncProgressStore.get(
      getWechatAccountSyncProgressKey(userId, fakeid)
    ) || null
  );
}
