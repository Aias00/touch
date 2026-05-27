'use client';

import { useState } from 'react';
import { toast } from 'sonner';

import { Button } from '@/shared/components/ui/button';
import { Badge } from '@/shared/components/ui/badge';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/shared/components/ui/card';
import { Input } from '@/shared/components/ui/input';
import { Progress } from '@/shared/components/ui/progress';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/shared/components/ui/table';
import { DateTimeText } from '@/shared/components/common/date-time-text';

export function AccountSearch({
  title,
  description,
  initialBoundAccounts,
  showCredentialColumns = true,
  labels,
}: {
  title: string;
  description: string;
  initialBoundAccounts: Array<{
    id: string;
    fakeid: string;
    nickname: string;
    alias: string;
    lastSyncedAt: string;
    articleCount: number;
    credentialReady: boolean;
    credentialSource: string;
    credentialCapturedAt: string;
  }>;
  showCredentialColumns?: boolean;
  labels: {
    searchPlaceholder: string;
    search: string;
    bind: string;
    sync: string;
    status: string;
    syncing: string;
    cooldown: string;
    syncCompleted: string;
    resumable: string;
    progress: string;
    processed: string;
    retryInPrefix: string;
    resumeHint: string;
    neverSynced: string;
    articleCount: string;
    lastSyncedAt: string;
    credential: string;
    credentialUpdatedAt: string;
    credentialMissing: string;
    credentialActive: string;
    credentialSourcePrefix: string;
    historyAvailable: string;
    syncTimeUnknown: string;
  };
}) {
  const [keyword, setKeyword] = useState('');
  const [results, setResults] = useState<any[]>([]);
  const [boundAccounts, setBoundAccounts] = useState(initialBoundAccounts);
  const [isSearching, setIsSearching] = useState(false);
  const [bindingFakeid, setBindingFakeid] = useState<string | null>(null);
  const [syncingFakeid, setSyncingFakeid] = useState<string | null>(null);
  const [syncProgressByFakeid, setSyncProgressByFakeid] = useState<
    Record<
      string,
      {
        status: string;
        totalCount: number;
        processedCount: number;
        syncedCount: number;
        progressPercent: number;
        errorMessage: string;
        updatedAt?: string;
      }
    >
  >({});

  function getCredentialBadgeVariant(account: (typeof boundAccounts)[number]) {
    return account.credentialReady ? 'default' : 'outline';
  }

  function getCredentialText(account: (typeof boundAccounts)[number]) {
    if (!account.credentialReady) {
      return labels.credentialMissing;
    }

    return account.credentialSource
      ? `${labels.credentialActive} · ${labels.credentialSourcePrefix}${account.credentialSource}`
      : labels.credentialActive;
  }

  function getSyncStatusText(
    fakeid: string,
    lastSyncedAt: string,
    articleCount: number
  ) {
    const progress = syncProgressByFakeid[fakeid];
    if (!progress) {
      if (lastSyncedAt) {
        return labels.syncCompleted;
      }
      if (articleCount > 0) {
        return labels.historyAvailable;
      }
      return labels.neverSynced;
    }

    if (progress.status === 'running') {
      return labels.syncing;
    }

    if (progress.status === 'cooldown') {
      return labels.cooldown;
    }

    if (progress.status === 'completed') {
      return labels.syncCompleted;
    }

    if (progress.status === 'failed') {
      if (progress.errorMessage.startsWith('resume:')) {
        return labels.resumable;
      }
      return progress.errorMessage || 'sync failed';
    }

    if (lastSyncedAt) {
      return labels.syncCompleted;
    }
    if (articleCount > 0) {
      return labels.historyAvailable;
    }
    return labels.neverSynced;
  }

  function getSyncProgressText(fakeid: string, articleCount: number) {
    const progress = syncProgressByFakeid[fakeid];
    if (!progress) {
      return `${labels.processed}: ${articleCount} / ${articleCount}`;
    }

    const processedCount = Math.max(0, progress.processedCount ?? 0);
    const totalCount = Math.max(0, progress.totalCount ?? articleCount);
    const normalizedTotalCount = totalCount || articleCount;
    const baseText = `${labels.processed}: ${processedCount} / ${normalizedTotalCount}`;

    if (progress.status === 'cooldown' && progress.errorMessage) {
      return `${baseText}（${labels.retryInPrefix} ${progress.errorMessage}）`;
    }

    if (progress.status === 'failed' && progress.errorMessage.startsWith('resume:')) {
      return `${baseText}（${labels.resumeHint}）`;
    }

    return baseText;
  }

  async function searchAccounts() {
    if (!keyword.trim()) {
      toast.error('Please enter a public account nickname to search.');
      return;
    }

    setIsSearching(true);
    try {
      const response = await fetch(
        `/api/wechat-export/accounts/search?keyword=${encodeURIComponent(keyword)}`
      );
      const result = await response.json();
      if (result.code !== 0) {
        throw new Error(result.message || 'search failed');
      }
      setResults(result.data?.items || []);
      if ((result.data?.items || []).length === 0) {
        toast.error('No matching public account was found.');
      }
    } catch (error: any) {
      toast.error(error?.message || 'search failed');
    } finally {
      setIsSearching(false);
    }
  }

  async function bindAccount(account: any) {
    setBindingFakeid(account.fakeid);
    try {
      const response = await fetch('/api/wechat-export/accounts/bind', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(account),
      });
      const result = await response.json();
      if (result.code !== 0 || !result.data) {
        throw new Error(result.message || 'bind failed');
      }

      toast.success(`Bound ${account.nickname}`);
      window.location.reload();
    } catch (error: any) {
      toast.error(error?.message || 'bind failed');
    } finally {
      setBindingFakeid(null);
    }
  }

  async function syncAccount(fakeid: string) {
    setSyncingFakeid(fakeid);
    setSyncProgressByFakeid((currentProgressByFakeid) => ({
      ...currentProgressByFakeid,
        [fakeid]: {
          status: 'running',
          totalCount: 0,
          processedCount: 0,
          syncedCount: 0,
          progressPercent: 0,
          errorMessage: '',
          updatedAt: new Date().toISOString(),
        },
      }));

    const interval = window.setInterval(async () => {
      try {
        const statusResponse = await fetch(
          `/api/wechat-export/accounts/sync/status?fakeid=${encodeURIComponent(fakeid)}`
        );
        const statusResult = await statusResponse.json();
        if (statusResult.code === 0 && statusResult.data) {
          setSyncProgressByFakeid((currentProgressByFakeid) => ({
            ...currentProgressByFakeid,
            [fakeid]: statusResult.data,
          }));
        }
      } catch {
        // keep last visible progress on polling failures
      }
    }, 1000);

    try {
      const response = await fetch('/api/wechat-export/accounts/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fakeid }),
      });
      const result = await response.json();
      if (result.code !== 0) {
        throw new Error(result.message || 'sync failed');
      }

      const syncedCount = result.data?.syncedCount ?? 0;
      toast.success(`Synced ${syncedCount} articles for ${fakeid}.`);
      setBoundAccounts((currentAccounts) =>
        currentAccounts.map((account) =>
          account.fakeid === fakeid
            ? {
                ...account,
                articleCount:
                  result.data?.currentArticleCount ?? account.articleCount,
                lastSyncedAt:
                  result.data?.lastSyncedAt ?? new Date().toISOString(),
              }
            : account
        )
      );
      setSyncProgressByFakeid((currentProgressByFakeid) => ({
        ...currentProgressByFakeid,
        [fakeid]: {
          status: 'completed',
          totalCount: result.data?.currentArticleCount ?? syncedCount,
          processedCount: result.data?.currentArticleCount ?? syncedCount,
          syncedCount,
          progressPercent: 100,
          errorMessage: '',
          updatedAt:
            result.data?.lastSyncedAt ??
            syncProgressByFakeid[fakeid]?.updatedAt ??
            new Date().toISOString(),
        },
      }));
    } catch (error: any) {
      toast.error(error?.message || 'sync failed');
      setSyncProgressByFakeid((currentProgressByFakeid) => ({
        ...currentProgressByFakeid,
        [fakeid]: {
          status: 'failed',
          totalCount: currentProgressByFakeid[fakeid]?.totalCount || 0,
          processedCount: currentProgressByFakeid[fakeid]?.processedCount || 0,
          syncedCount: currentProgressByFakeid[fakeid]?.syncedCount || 0,
          progressPercent: currentProgressByFakeid[fakeid]?.progressPercent || 0,
          errorMessage: error?.message || 'sync failed',
          updatedAt:
            currentProgressByFakeid[fakeid]?.updatedAt ||
            new Date().toISOString(),
        },
      }));
    } finally {
      window.clearInterval(interval);
      setSyncingFakeid(null);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="flex gap-3">
          <Input
            value={keyword}
            onChange={(event) => setKeyword(event.target.value)}
            placeholder={labels.searchPlaceholder}
          />
          <Button onClick={searchAccounts} disabled={isSearching}>
            {isSearching ? `${labels.search}...` : labels.search}
          </Button>
        </div>

        {results.length > 0 ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nickname</TableHead>
                <TableHead>Alias</TableHead>
                <TableHead>Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {results.map((account) => (
                <TableRow key={`${account.fakeid}-${account.nickname}`}>
                  <TableCell>{account.nickname}</TableCell>
                  <TableCell>{account.alias}</TableCell>
                  <TableCell>
                    <Button
                      size="sm"
                      onClick={() => bindAccount(account)}
                      disabled={bindingFakeid === account.fakeid}
                    >
                      {bindingFakeid === account.fakeid
                        ? `${labels.bind}...`
                        : labels.bind}
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : null}

        {boundAccounts.length > 0 ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Bound account</TableHead>
                <TableHead>fakeid</TableHead>
                <TableHead>{labels.articleCount}</TableHead>
                <TableHead>{labels.lastSyncedAt}</TableHead>
                {showCredentialColumns ? (
                  <>
                    <TableHead>{labels.credential}</TableHead>
                    <TableHead>{labels.credentialUpdatedAt}</TableHead>
                  </>
                ) : null}
                <TableHead>{labels.status}</TableHead>
                <TableHead>{labels.progress}</TableHead>
                <TableHead>Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {boundAccounts.map((account) => (
                <TableRow key={account.id}>
                  <TableCell>{account.nickname}</TableCell>
                  <TableCell>{account.fakeid}</TableCell>
                  <TableCell>{account.articleCount}</TableCell>
                  <TableCell>
                    {syncProgressByFakeid[account.fakeid]?.status === 'completed'
                      ? (
                        <DateTimeText
                          value={
                            syncProgressByFakeid[account.fakeid].updatedAt ||
                            account.lastSyncedAt
                          }
                        />
                      )
                      : account.lastSyncedAt
                      ? <DateTimeText value={account.lastSyncedAt} />
                      : account.articleCount > 0
                      ? labels.syncTimeUnknown
                      : labels.neverSynced}
                  </TableCell>
                  {showCredentialColumns ? (
                    <>
                      <TableCell>
                        <Badge variant={getCredentialBadgeVariant(account)}>
                          {getCredentialText(account)}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        {account.credentialCapturedAt
                          ? <DateTimeText value={account.credentialCapturedAt} />
                          : '-'}
                      </TableCell>
                    </>
                  ) : null}
                  <TableCell>
                    {getSyncStatusText(
                      account.fakeid,
                      account.lastSyncedAt,
                      account.articleCount
                    )}
                  </TableCell>
                  <TableCell className="min-w-56">
                    <div className="space-y-2">
                      <div className="text-muted-foreground text-xs">
                        {getSyncProgressText(account.fakeid, account.articleCount)}
                      </div>
                      <Progress
                        value={
                          syncProgressByFakeid[account.fakeid]?.progressPercent ??
                          (account.articleCount > 0 ? 100 : 0)
                        }
                      />
                    </div>
                  </TableCell>
                  <TableCell>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => syncAccount(account.fakeid)}
                      disabled={syncingFakeid === account.fakeid}
                    >
                      {syncingFakeid === account.fakeid
                        ? `${labels.sync}...`
                        : labels.sync}
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : null}
      </CardContent>
    </Card>
  );
}
