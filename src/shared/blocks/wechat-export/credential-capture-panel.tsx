'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';

import {
  buildCapturedWechatCredential,
  CapturedWechatCredential,
  WechatCapturedCredentialRecord,
  WECHAT_CREDENTIAL_WS_URL,
} from '@/shared/lib/wechat-credential-capture';
import { Badge } from '@/shared/components/ui/badge';
import { Button } from '@/shared/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/shared/components/ui/card';
import { Input } from '@/shared/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/components/ui/select';
import { DateTimeText } from '@/shared/components/common/date-time-text';

const LOCAL_STORAGE_WS_URL = 'wechat-export:credential-ws-url';
const WXDOWN_RELEASE_URL =
  'https://github.com/wechat-article/wxdown-service/releases/latest';

type ConnectionState = 'idle' | 'connecting' | 'connected' | 'error';

type PairingStatus =
  | 'pending'
  | 'attached'
  | 'captured'
  | 'completed'
  | 'expired'
  | 'failed';

type PairingCaptureSummary = {
  biz: string;
  nickname?: string;
  time: string;
  valid: boolean;
};

type PairingSessionSummary = {
  id: string;
  targetFakeid: string;
  status: PairingStatus;
  deviceId: string;
  helperVersion: string;
  captureCount: number;
  attachedAt: string | null;
  lastSeenAt: string | null;
  lastCaptureAt: string | null;
  expiresAt: string | null;
  errorMessage: string;
  captures: PairingCaptureSummary[];
  pairingToken?: string;
  helperLaunchCommand?: string;
};

export function CredentialCapturePanel({
  accounts,
  labels,
}: {
  accounts: Array<{ fakeid: string; nickname: string }>;
  labels: {
    title: string;
    description: string;
    pairTitle: string;
    pairDescription: string;
    pairTargetLabel: string;
    pairCreate: string;
    pairRefresh: string;
    pairCodeLabel: string;
    pairCommandLabel: string;
    pairStatusLabel: string;
    pairStatusPending: string;
    pairStatusAttached: string;
    pairStatusCaptured: string;
    pairStatusCompleted: string;
    pairStatusExpired: string;
    pairStatusFailed: string;
    pairAttachedAt: string;
    pairLastCaptureAt: string;
    pairExpiresAt: string;
    wxdownService: string;
    wsUrl: string;
    advancedSettings: string;
    downloadHelper: string;
    connectionLabel: string;
    statusIdle: string;
    statusConnecting: string;
    statusConnected: string;
    statusError: string;
    stepTitle: string;
    stepDownload: string;
    stepStart: string;
    stepOpen: string;
    stepImport: string;
    helperTip: string;
    startMonitor: string;
    stopMonitor: string;
    importCredential: string;
    valid: string;
    expired: string;
    capturedList: string;
    savedHint: string;
  };
}) {
  const mode = 'wxdown';
  const [wsUrl, setWsUrl] = useState(WECHAT_CREDENTIAL_WS_URL);
  const [monitoring, setMonitoring] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [connectionState, setConnectionState] = useState<ConnectionState>('idle');
  const [lastError, setLastError] = useState('');
  const [selectedFakeid, setSelectedFakeid] = useState(accounts[0]?.fakeid || '');
  const [pairingSession, setPairingSession] = useState<PairingSessionSummary | null>(
    null
  );
  const [creatingPairing, setCreatingPairing] = useState(false);
  const [refreshingPairing, setRefreshingPairing] = useState(false);
  const [capturedCredentials, setCapturedCredentials] = useState<
    CapturedWechatCredential[]
  >([]);
  const [importingFakeid, setImportingFakeid] = useState<string | null>(null);
  const [importingPairingBiz, setImportingPairingBiz] = useState<string | null>(null);
  const router = useRouter();

  const monitorTimerRef = useRef<number | null>(null);
  const webSocketRef = useRef<WebSocket | null>(null);

  const accountMap = useMemo(
    () => Object.fromEntries(accounts.map((account) => [account.fakeid, account.nickname])),
    [accounts]
  );

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }

    setWsUrl(window.localStorage.getItem(LOCAL_STORAGE_WS_URL) || WECHAT_CREDENTIAL_WS_URL);
  }, []);

  useEffect(() => {
    return () => {
      if (monitorTimerRef.current) {
        window.clearInterval(monitorTimerRef.current);
      }
      if (webSocketRef.current) {
        webSocketRef.current.close();
      }
    };
  }, []);

  useEffect(() => {
    if (!pairingSession?.id) {
      return;
    }

    if (['completed', 'expired', 'failed'].includes(pairingSession.status)) {
      return;
    }

    const interval = window.setInterval(() => {
      void refreshPairingSession(pairingSession.id);
    }, 3000);

    return () => {
      window.clearInterval(interval);
    };
  }, [pairingSession?.id, pairingSession?.status]);

  useEffect(() => {
    if (connectionState !== 'connected') {
      return;
    }
    if (!pairingSession?.id || !pairingSession.pairingToken) {
      return;
    }
    if (!webSocketRef.current) {
      return;
    }

    webSocketRef.current.send(
      JSON.stringify({
        type: 'attach_pairing',
        saasBaseUrl: window.location.origin,
        pairingId: pairingSession.id,
        pairingToken: pairingSession.pairingToken,
      })
    );
  }, [connectionState, pairingSession?.id, pairingSession?.pairingToken]);

  function updateCapturedCredentials(records: WechatCapturedCredentialRecord[]) {
    const nextCredentials = records
      .map((record) => buildCapturedWechatCredential(record))
      .filter((credential): credential is CapturedWechatCredential => !!credential)
      .sort((left, right) => right.timestamp - left.timestamp);

    setCapturedCredentials(nextCredentials);
  }

  function stopMonitoring() {
    setMonitoring(false);
    setConnectionState('idle');
    setLastError('');
    if (monitorTimerRef.current) {
      window.clearInterval(monitorTimerRef.current);
      monitorTimerRef.current = null;
    }
    if (webSocketRef.current) {
      webSocketRef.current.close();
      webSocketRef.current = null;
    }
  }

  function startWxdownMonitoring() {
    setMonitoring(true);
    setConnectionState('connecting');
    setLastError('');
    window.localStorage.setItem(LOCAL_STORAGE_WS_URL, wsUrl);

    try {
      const ws = new WebSocket(wsUrl);
      webSocketRef.current = ws;

      ws.addEventListener('open', () => {
        setConnectionState('connected');
        toast.success('已连接 wxdown-service');
      });
      ws.addEventListener('message', (event) => {
        try {
          const payload = JSON.parse(
            event.data
          ) as
            | WechatCapturedCredentialRecord[]
            | { type?: string; ok?: boolean };

          if (!Array.isArray(payload)) {
            if (payload.type === 'attach_pairing_ack' && payload.ok && pairingSession?.id) {
              void refreshPairingSession(pairingSession.id);
            }
            return;
          }

          updateCapturedCredentials(payload);
        } catch (error) {
          console.warn('parse wsdown credential payload failed', error);
        }
      });
      ws.addEventListener('close', () => {
        setMonitoring(false);
        setConnectionState('idle');
      });
      ws.addEventListener('error', () => {
        setMonitoring(false);
        setConnectionState('error');
        setLastError('wxdown-service 连接失败');
        toast.error('wxdown-service 连接失败');
      });
    } catch (error: any) {
      setMonitoring(false);
      setConnectionState('error');
      setLastError(error?.message || 'wxdown-service 连接失败');
      toast.error(error?.message || 'wxdown-service 连接失败');
    }
  }

  function getPairingStatusLabel(status: PairingStatus) {
    switch (status) {
      case 'attached':
        return labels.pairStatusAttached;
      case 'captured':
        return labels.pairStatusCaptured;
      case 'completed':
        return labels.pairStatusCompleted;
      case 'expired':
        return labels.pairStatusExpired;
      case 'failed':
        return labels.pairStatusFailed;
      default:
        return labels.pairStatusPending;
    }
  }

  function getPairingStatusVariant(status: PairingStatus) {
    switch (status) {
      case 'completed':
        return 'default' as const;
      case 'captured':
      case 'attached':
        return 'secondary' as const;
      case 'failed':
      case 'expired':
        return 'destructive' as const;
      default:
        return 'outline' as const;
    }
  }

  async function refreshPairingSession(id: string) {
    setRefreshingPairing(true);
    try {
      const response = await fetch(`/api/wechat-export/helper/pairings/${id}`);
      const result = await response.json();
      if (result.code !== 0) {
        throw new Error(result.message || '刷新配对状态失败');
      }
      setPairingSession((currentPairing) => ({
        ...(currentPairing || {}),
        ...(result.data || {}),
      }));
    } catch (error: any) {
      toast.error(error?.message || '刷新配对状态失败');
    } finally {
      setRefreshingPairing(false);
    }
  }

  async function createPairingSession() {
    setCreatingPairing(true);
    try {
      const response = await fetch('/api/wechat-export/helper/pairings', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          targetFakeid: selectedFakeid,
        }),
      });
      const result = await response.json();
      if (result.code !== 0 || !result.data) {
        throw new Error(result.message || '创建配对会话失败');
      }
      setPairingSession(result.data);
      toast.success('已创建配对会话');
    } catch (error: any) {
      toast.error(error?.message || '创建配对会话失败');
    } finally {
      setCreatingPairing(false);
    }
  }

  async function importCredential(credential: CapturedWechatCredential) {
    setImportingFakeid(credential.biz);
    try {
      const response = await fetch('/api/wechat-export/credentials', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          fakeid: credential.biz,
          source: mode,
          payload: credential,
        }),
      });
      const result = await response.json();
      if (result.code !== 0) {
        throw new Error(result.message || '导入凭证失败');
      }

      toast.success(`已导入公众号凭证：${accountMap[credential.biz] || credential.biz}`);
      router.refresh();
    } catch (error: any) {
      toast.error(error?.message || '导入凭证失败');
    } finally {
      setImportingFakeid(null);
    }
  }

  async function importPairingCapture(biz: string) {
    if (!pairingSession?.id) {
      return;
    }

    setImportingPairingBiz(biz);
    try {
      const response = await fetch(
        `/api/wechat-export/helper/pairings/${pairingSession.id}/import`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ biz }),
        }
      );
      const result = await response.json();
      if (result.code !== 0) {
        throw new Error(result.message || '导入凭证失败');
      }

      toast.success(`已导入公众号凭证：${accountMap[biz] || biz}`);
      router.refresh();
      await refreshPairingSession(pairingSession.id);
    } catch (error: any) {
      toast.error(error?.message || '导入凭证失败');
    } finally {
      setImportingPairingBiz(null);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{labels.title}</CardTitle>
        <CardDescription>{labels.description}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="bg-muted/40 border-border space-y-4 rounded-xl border px-4 py-4">
          <div className="space-y-1">
            <p className="text-sm font-medium">{labels.pairTitle}</p>
            <p className="text-muted-foreground text-sm leading-6">
              {labels.pairDescription}
            </p>
          </div>

          <div className="grid gap-3 md:grid-cols-[1fr_auto_auto]">
            <Select value={selectedFakeid} onValueChange={setSelectedFakeid}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder={labels.pairTargetLabel} />
              </SelectTrigger>
              <SelectContent>
                {accounts.map((account) => (
                  <SelectItem key={account.fakeid} value={account.fakeid}>
                    {account.nickname} · {account.fakeid}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button onClick={createPairingSession} disabled={!selectedFakeid || creatingPairing}>
              {creatingPairing ? `${labels.pairCreate}...` : labels.pairCreate}
            </Button>
            <Button
              variant="outline"
              onClick={() => pairingSession?.id && refreshPairingSession(pairingSession.id)}
              disabled={!pairingSession?.id || refreshingPairing}
            >
              {refreshingPairing ? `${labels.pairRefresh}...` : labels.pairRefresh}
            </Button>
          </div>

          {pairingSession ? (
            <div className="space-y-3 rounded-xl border border-dashed px-4 py-4">
              <div className="flex flex-wrap items-center gap-3">
                <Badge variant={getPairingStatusVariant(pairingSession.status)}>
                  {labels.pairStatusLabel} · {getPairingStatusLabel(pairingSession.status)}
                </Badge>
                {pairingSession.expiresAt ? (
                  <span className="text-muted-foreground text-xs">
                    {labels.pairExpiresAt}：<DateTimeText value={pairingSession.expiresAt} />
                  </span>
                ) : null}
              </div>

              {pairingSession.pairingToken ? (
                <div className="space-y-1">
                  <p className="text-sm font-medium">{labels.pairCodeLabel}</p>
                  <pre className="bg-muted overflow-x-auto rounded-lg p-3 text-xs">
                    <code>{pairingSession.pairingToken}</code>
                  </pre>
                </div>
              ) : null}

              {pairingSession.helperLaunchCommand ? (
                <div className="space-y-1">
                  <p className="text-sm font-medium">{labels.pairCommandLabel}</p>
                  <pre className="bg-muted overflow-x-auto rounded-lg p-3 text-xs">
                    <code>{pairingSession.helperLaunchCommand}</code>
                  </pre>
                </div>
              ) : null}

              <div className="text-muted-foreground flex flex-wrap gap-4 text-xs">
                {pairingSession.attachedAt ? (
                  <span>
                    {labels.pairAttachedAt}：<DateTimeText value={pairingSession.attachedAt} />
                  </span>
                ) : null}
                {pairingSession.lastCaptureAt ? (
                  <span>
                    {labels.pairLastCaptureAt}：
                    <DateTimeText value={pairingSession.lastCaptureAt} />
                  </span>
                ) : null}
              </div>
            </div>
          ) : null}
        </div>

        {showAdvanced ? (
        <div className="bg-muted/40 border-border space-y-4 rounded-xl border px-4 py-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <p className="text-sm font-medium">{labels.wxdownService}</p>
              <p className="text-muted-foreground text-xs">{labels.helperTip}</p>
            </div>
            <Badge
              variant={
                connectionState === 'connected'
                  ? 'default'
                  : connectionState === 'error'
                    ? 'destructive'
                    : 'outline'
              }
            >
              {labels.connectionLabel}
              {' · '}
              {connectionState === 'connected'
                ? labels.statusConnected
                : connectionState === 'connecting'
                  ? labels.statusConnecting
                  : connectionState === 'error'
                    ? labels.statusError
                    : labels.statusIdle}
            </Badge>
          </div>

          <div className="space-y-2">
            <p className="text-sm font-medium">{labels.stepTitle}</p>
            <ol className="text-muted-foreground list-decimal space-y-1 pl-5 text-sm leading-6">
              <li>{labels.stepDownload}</li>
              <li>{labels.stepStart}</li>
              <li>{labels.stepOpen}</li>
              <li>{labels.stepImport}</li>
            </ol>
          </div>

          {lastError ? (
            <p className="text-destructive text-xs leading-6">{lastError}</p>
          ) : null}

          <div className="flex flex-wrap gap-3">
            <Button asChild variant="outline">
              <a
                href={WXDOWN_RELEASE_URL}
                target="_blank"
                rel="noreferrer"
              >
                {labels.downloadHelper}
              </a>
            </Button>
            <Button onClick={monitoring ? stopMonitoring : startWxdownMonitoring}>
              {monitoring ? labels.stopMonitor : labels.startMonitor}
            </Button>
            <Button
              variant="ghost"
              onClick={() => setShowAdvanced((value) => !value)}
            >
              {labels.advancedSettings}
            </Button>
          </div>
        </div>
        ) : null}

        {showAdvanced ? (
          <div className="space-y-2">
            <p className="text-sm font-medium">{labels.advancedSettings}</p>
            <Input
              value={wsUrl}
              onChange={(event) => setWsUrl(event.target.value)}
              placeholder={labels.wsUrl}
            />
          </div>
        ) : null}

        <div className="space-y-3">
          <div className="space-y-1">
            <p className="text-sm font-medium">{labels.capturedList}</p>
            <p className="text-muted-foreground text-xs">{labels.savedHint}</p>
          </div>
          {pairingSession?.captures?.length ? (
            <div className="space-y-3">
              {pairingSession.captures.map((credential) => (
                <div
                  key={`${credential.biz}-${credential.time}`}
                  className="border-border bg-muted/30 rounded-xl border px-4 py-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <p className="font-medium">
                        {credential.nickname || accountMap[credential.biz] || credential.biz}
                      </p>
                      <p className="text-muted-foreground text-xs">
                        fakeid: {credential.biz}
                      </p>
                      <p className="text-muted-foreground text-xs">
                        {credential.time}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant={credential.valid ? 'default' : 'destructive'}>
                        {credential.valid ? labels.valid : labels.expired}
                      </Badge>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => importPairingCapture(credential.biz)}
                        disabled={importingPairingBiz === credential.biz}
                      >
                        {importingPairingBiz === credential.biz
                          ? `${labels.importCredential}...`
                          : labels.importCredential}
                      </Button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : capturedCredentials.length === 0 ? (
            <p className="text-muted-foreground text-sm">-</p>
          ) : (
            <div className="space-y-3">
              {capturedCredentials.map((credential) => (
                <div
                  key={`${credential.biz}-${credential.timestamp}`}
                  className="border-border bg-muted/30 rounded-xl border px-4 py-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <p className="font-medium">
                        {credential.nickname || accountMap[credential.biz] || credential.biz}
                      </p>
                      <p className="text-muted-foreground text-xs">
                        fakeid: {credential.biz}
                      </p>
                      <p className="text-muted-foreground text-xs">
                        {credential.time}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant={credential.valid ? 'default' : 'destructive'}>
                        {credential.valid ? labels.valid : labels.expired}
                      </Badge>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => importCredential(credential)}
                        disabled={importingFakeid === credential.biz}
                      >
                        {importingFakeid === credential.biz
                          ? `${labels.importCredential}...`
                          : labels.importCredential}
                      </Button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
