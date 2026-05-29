'use client';

import { useState } from 'react';
import { toast } from 'sonner';

import { useRouter } from '@/core/i18n/navigation';

import { Button } from '@/shared/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/shared/components/ui/dialog';

export function ExportDialog({
  itemIds,
  triggerLabel,
  labels,
}: {
  itemIds: string[];
  triggerLabel: string;
  labels: {
    title: string;
    description: string;
    submit: string;
    cancel: string;
  };
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState(false);

  async function createTask() {
    setCreating(true);
    try {
      const res = await fetch('/api/hot/export/tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ itemIds }),
      });
      const data = await res.json();
      if (data.code !== 0) throw new Error(data.message || 'create task failed');

      setOpen(false);
      router.push('/hot/exports');
    } catch (err: any) {
      toast.error(err?.message || 'create task failed');
    } finally {
      setCreating(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm">
          {triggerLabel}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{labels.title}</DialogTitle>
          <DialogDescription>
            {labels.description} ({itemIds.length} item{itemIds.length > 1 ? 's' : ''})
          </DialogDescription>
        </DialogHeader>
        <div className="flex justify-end gap-3">
          <Button variant="outline" onClick={() => setOpen(false)} disabled={creating}>
            {labels.cancel}
          </Button>
          <Button onClick={createTask} disabled={creating}>
            {creating ? `${labels.submit}...` : labels.submit}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
