'use client';

import { useEffect, useState } from 'react';

import { Badge } from '@/shared/components/ui/badge';
import { Button } from '@/shared/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/shared/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/shared/components/ui/table';
import { DateTimeText } from '@/shared/components/common/date-time-text';

interface HotTaskRow {
  id: string;
  status: string;
  selectedItemCount: number;
  title: string;
  createdAt: string;
  expiresAt: string;
  artifacts: Array<{ id: string; format: string }>;
}

export function HotExportTaskList({
  title,
  description,
  emptyMessage,
  downloadLabel,
  workerHint,
  statusLabels = {},
  tasks: initialTasks,
}: {
  title: string;
  description: string;
  emptyMessage: string;
  downloadLabel: string;
  workerHint: string;
  statusLabels?: Record<string, string>;
  tasks: HotTaskRow[];
}) {
  const [tasks, setTasks] = useState(initialTasks);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  useEffect(() => {
    setTasks(initialTasks);
  }, [initialTasks]);

  function getStatusVariant(status: string) {
    switch (status) {
      case 'completed':
        return 'default' as const;
      case 'completed_with_errors':
        return 'secondary' as const;
      case 'failed':
        return 'destructive' as const;
      default:
        return 'outline' as const;
    }
  }

  async function downloadArtifact(artifact: { id: string; format: string }) {
    setDownloadingId(artifact.id);
    try {
      const res = await fetch(
        `/api/hot/export/artifacts/${artifact.id}/download`
      );
      if (!res.ok) throw new Error('download failed');

      const blob = await res.blob();
      const disposition = res.headers.get('Content-Disposition') || '';
      const match = disposition.match(/filename="?([^";\n]+)"?/);
      const fileName = match?.[1] || `hot-export.${artifact.format}`;

      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch {
      window.open(
        `/api/hot/export/artifacts/${artifact.id}/download`,
        '_blank'
      );
    } finally {
      setDownloadingId(null);
    }
  }

  // Auto-poll while any task is active
  useEffect(() => {
    const hasActive = tasks.some((t) =>
      ['queued', 'processing'].includes(t.status)
    );
    if (!hasActive) return;

    const interval = window.setInterval(async () => {
      try {
        const res = await fetch('/api/hot/export/tasks?page=1&pageSize=100');
        const result = await res.json();
        if (result.code !== 0 || !result.data?.tasks) return;

        setTasks(
          result.data.tasks.map((t: any) => ({
            id: t.id,
            status: t.status,
            selectedItemCount: t.selectedItemCount,
            title: t.itemTitles?.[0] || '',
            createdAt: t.createdAt ? new Date(t.createdAt).toISOString() : '',
            expiresAt: t.expiresAt ? new Date(t.expiresAt).toISOString() : '',
            artifacts: t.artifacts || [],
          }))
        );
      } catch {
        // keep current state on polling failures
      }
    }, 3000);

    return () => window.clearInterval(interval);
  }, [tasks]);

  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="bg-muted/40 border-border rounded-xl border px-4 py-3">
          <p className="text-muted-foreground text-xs leading-6">{workerHint}</p>
        </div>
        {tasks.length === 0 ? (
          <p className="text-muted-foreground text-sm">{emptyMessage}</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-[30%]">Task</TableHead>
                <TableHead className="w-[15%]">Status</TableHead>
                <TableHead className="w-[8%]">Items</TableHead>
                <TableHead className="w-[20%]">Created</TableHead>
                <TableHead className="w-[27%]">Artifacts</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {tasks.map((task) => (
                <TableRow key={task.id}>
                  <TableCell className="max-w-xs whitespace-normal">
                    <div className="space-y-1">
                      <p className="font-medium break-words">
                        {task.title || `${task.id.slice(0, 8)}...`}
                      </p>
                      <p className="text-muted-foreground text-xs">
                        {task.id.slice(0, 8)}...
                        {task.selectedItemCount > 1
                          ? ` · ${task.selectedItemCount} items`
                          : ''}
                      </p>
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge variant={getStatusVariant(task.status)}>
                      {statusLabels[task.status] || task.status}
                    </Badge>
                  </TableCell>
                  <TableCell className="font-mono tabular-nums">
                    {task.selectedItemCount}
                  </TableCell>
                  <TableCell className="font-mono tabular-nums whitespace-normal">
                    <DateTimeText value={task.createdAt} withSeconds={false} />
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-2">
                      {(task.artifacts || []).map((a) => (
                        <Button
                          key={a.id}
                          size="sm"
                          variant="outline"
                          onClick={() => void downloadArtifact(a)}
                          disabled={downloadingId === a.id}
                        >
                          {downloadingId === a.id
                            ? `${downloadLabel} ${a.format}...`
                            : `${downloadLabel} ${a.format}`}
                        </Button>
                      ))}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}
