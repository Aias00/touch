'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';

import { Button } from '@/shared/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/shared/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/components/ui/select';
import { Textarea } from '@/shared/components/ui/textarea';

export function CredentialForm({
  accounts,
  labels,
}: {
  accounts: Array<{ fakeid: string; nickname: string }>;
  labels: {
    title: string;
    placeholder: string;
    save: string;
    selectPlaceholder: string;
    helperTitle: string;
    helperText: string;
    fieldsHint: string;
  };
}) {
  const [fakeid, setFakeid] = useState(accounts[0]?.fakeid || '');
  const [payload, setPayload] = useState('');
  const router = useRouter();

  const fakeidPlaceholder = useMemo(
    () => accounts.find((account) => account.fakeid === fakeid)?.nickname || '',
    [accounts, fakeid]
  );

  async function saveCredentials() {
    const parsed = JSON.parse(payload);
    await fetch('/api/wechat-export/credentials', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fakeid,
        payload: parsed,
        source: 'manual',
      }),
    });
    router.refresh();
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{labels.title}</CardTitle>
        <CardDescription>{fakeidPlaceholder}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <Select value={fakeid} onValueChange={setFakeid}>
          <SelectTrigger className="w-full">
            <SelectValue placeholder={labels.selectPlaceholder} />
          </SelectTrigger>
          <SelectContent>
            {accounts.map((account) => (
              <SelectItem key={account.fakeid} value={account.fakeid}>
                {account.nickname} · {account.fakeid}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <div className="bg-muted/40 border-border space-y-2 rounded-xl border px-4 py-3">
          <p className="text-sm font-medium">{labels.helperTitle}</p>
          <p className="text-sm leading-6">{labels.helperText}</p>
          <p className="text-muted-foreground text-xs leading-6">{labels.fieldsHint}</p>
        </div>
        <Textarea
          value={payload}
          onChange={(event) => setPayload(event.target.value)}
          placeholder={labels.placeholder}
          className="min-h-52"
        />
        <Button onClick={saveCredentials} disabled={!fakeid || !payload}>
          {labels.save}
        </Button>
      </CardContent>
    </Card>
  );
}
