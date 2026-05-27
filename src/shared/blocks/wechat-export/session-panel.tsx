'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/button';
import { DateTimeText } from '@/shared/components/common/date-time-text';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/shared/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/shared/components/ui/dialog';

interface SessionSummary {
  id: string;
  status: string;
  loginAccountName: string;
  expiresAt: Date | string | null;
  lastValidatedAt: Date | string | null;
  hasToken: boolean;
}

export function SessionPanel({
  session,
  title,
  description,
  labels,
}: {
  session: SessionSummary | null;
  title: string;
  description: string;
  labels: {
    connected: string;
    notConnected: string;
    openQrcode: string;
    polling: string;
    logout: string;
    refresh: string;
    expiresAt: string;
    lastValidatedAt: string;
    unknown: string;
  };
}) {
  const [open, setOpen] = useState(false);
  const [qrcode, setQrcode] = useState<string>('');
  const [sessionId, setSessionId] = useState<string>('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);

  async function refreshStatus() {
    window.location.reload();
  }

  async function openQrcodeSession() {
    setLoading(true);
    setMessage('');

    try {
      const response = await fetch('/api/wechat-export/session/qrcode', {
        method: 'POST',
      });
      const result = await response.json();
      if (result.code !== 0) {
        throw new Error(result.message || 'failed to create qrcode session');
      }

      setSessionId(result.data.sessionId);
      setQrcode(
        `data:${result.data.qrcodeMimeType};base64,${result.data.qrcodeBase64}`
      );
      setOpen(true);

      const interval = window.setInterval(async () => {
        const pollResponse = await fetch('/api/wechat-export/session/poll', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ sessionId: result.data.sessionId }),
        });
        const pollResult = await pollResponse.json();
        if (pollResult.code !== 0) {
          setMessage(pollResult.message || '');
          return;
        }

        const status = pollResult.data?.session?.status;
        if (status === 'active') {
          window.clearInterval(interval);
          setOpen(false);
          window.location.reload();
        } else {
          setMessage(labels.polling);
        }
      }, 2000);
    } catch (error: any) {
      setMessage(error?.message || 'failed to open qrcode session');
    } finally {
      setLoading(false);
    }
  }

  async function logoutSession() {
    await fetch('/api/wechat-export/session/logout', { method: 'POST' });
    window.location.reload();
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2 text-sm">
          <p>{session?.hasToken ? labels.connected : labels.notConnected}</p>
          {session?.loginAccountName ? (
            <p className="text-muted-foreground">{session.loginAccountName}</p>
          ) : null}
          <div className="grid gap-2 pt-2 text-sm md:grid-cols-2">
            <div className="flex flex-col gap-1">
              <span className="text-muted-foreground">{labels.expiresAt}</span>
              {session?.expiresAt ? (
                <DateTimeText
                  value={String(session.expiresAt)}
                  empty={labels.unknown}
                  withSeconds={false}
                />
              ) : (
                <span>{labels.unknown}</span>
              )}
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-muted-foreground">
                {labels.lastValidatedAt}
              </span>
              {session?.lastValidatedAt ? (
                <DateTimeText
                  value={String(session.lastValidatedAt)}
                  empty={labels.unknown}
                  withSeconds={false}
                />
              ) : (
                <span>{labels.unknown}</span>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-3">
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button onClick={openQrcodeSession} disabled={loading}>
                {labels.openQrcode}
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>{labels.openQrcode}</DialogTitle>
                <DialogDescription>{message || labels.polling}</DialogDescription>
              </DialogHeader>
              <div className="flex justify-center">
                {qrcode ? (
                  <img src={qrcode} alt="wechat login qrcode" className="w-72" />
                ) : (
                  <div className="text-muted-foreground text-sm">{sessionId}</div>
                )}
              </div>
            </DialogContent>
          </Dialog>

          <Button variant="outline" onClick={refreshStatus}>
            {labels.refresh}
          </Button>

          {session?.hasToken ? (
            <Button variant="outline" onClick={logoutSession}>
              {labels.logout}
            </Button>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}
