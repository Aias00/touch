'use client';

import { useEffect, useState } from 'react';
import { toast } from 'sonner';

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

export function TaskTable({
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
  tasks: Array<{
    id: string;
    status: string;
    costCredits: number;
    selectedArticleCount: number;
    title: string;
    createdAt: string;
    expiresAt: string;
    artifacts: Array<{
      id: string;
      format: string;
    }>;
  }>;
}) {
  const [tasks, setTasks] = useState(initialTasks);
  const [downloadingArtifactId, setDownloadingArtifactId] = useState<string | null>(
    null
  );

  useEffect(() => {
    setTasks(initialTasks);
  }, [initialTasks]);

  function formatTaskId(taskId: string) {
    return taskId.replaceAll('-', '-\u200b');
  }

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
    setDownloadingArtifactId(artifact.id);

    try {
      const response = await fetch(
        `/api/wechat-export/artifacts/${artifact.id}/download?probe=1`
      );
      if (!response.ok) {
        let message = 'download failed';
        try {
          const errorPayload = await response.json();
          message = errorPayload?.message || message;
        } catch {
          // ignore parse failures and use default message
        }
        throw new Error(message);
      }

      const probeResult = await response.json();
      const fileName =
        probeResult?.data?.fileName || `wechat-export.${artifact.format}`;

      const link = document.createElement('a');
      link.href = `/api/wechat-export/artifacts/${artifact.id}/download`;
      link.download = fileName;
      link.rel = 'noopener';
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (error: any) {
      toast.error(error?.message || 'download failed');
    } finally {
      setDownloadingArtifactId(null);
    }
  }

  useEffect(() => {
    const hasActiveTask = tasks.some((task) =>
      ['queued', 'running', 'uploading'].includes(task.status)
    );
    if (!hasActiveTask) {
      return;
    }

    const interval = window.setInterval(async () => {
      try {
        const response = await fetch('/api/wechat-export/tasks?page=1&pageSize=100');
        const result = await response.json();
        if (result.code !== 0 || !result.data?.tasks) {
          return;
        }

        setTasks(
          result.data.tasks.map((task: any) => ({
            id: task.id,
            status: task.status,
            costCredits: task.costCredits,
            selectedArticleCount: task.selectedArticleCount,
            title: task.articleTitles?.[0] || '',
            createdAt: task.createdAt
              ? new Date(task.createdAt).toISOString()
              : '',
            expiresAt: task.expiresAt
              ? new Date(task.expiresAt).toISOString()
              : '',
            artifacts: task.artifacts || [],
          }))
        );
      } catch {
        // keep current table state on polling failures
      }
    }, 3000);

    return () => {
      window.clearInterval(interval);
    };
  }, [tasks]);

  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="bg-muted/40 border-border rounded-xl border px-4 py-3">
          <p className="text-muted-foreground text-xs leading-6">
            {workerHint}
          </p>
        </div>
        {tasks.length === 0 ? (
          <p>{emptyMessage}</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-[22%]">Task</TableHead>
                <TableHead className="w-[12%]">Status</TableHead>
                <TableHead className="w-[8%]">Credits</TableHead>
                <TableHead className="w-[8%]">Articles</TableHead>
                <TableHead className="w-[18%]">Created</TableHead>
                <TableHead className="w-[18%]">Expires</TableHead>
                <TableHead className="w-[14%]">Artifacts</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {tasks.map((task) => (
                <TableRow key={task.id} className="align-top">
                  <TableCell className="max-w-xs whitespace-normal">
                    <div className="space-y-1">
                      <p className="font-medium break-words">
                        {task.title || formatTaskId(task.id)}
                      </p>
                      <p className="text-muted-foreground text-xs">
                        {task.id.slice(0, 8)}...{task.selectedArticleCount > 1 ? ` · ${task.selectedArticleCount} articles` : ''}
                      </p>
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge variant={getStatusVariant(task.status)}>
                      {statusLabels[task.status] || task.status}
                    </Badge>
                  </TableCell>
                  <TableCell className="font-mono tabular-nums">
                    {task.costCredits}
                  </TableCell>
                  <TableCell className="font-mono tabular-nums">
                    {task.selectedArticleCount}
                  </TableCell>
                  <TableCell className="font-mono tabular-nums whitespace-normal">
                    <DateTimeText value={task.createdAt} withSeconds={false} />
                  </TableCell>
                  <TableCell className="font-mono tabular-nums whitespace-normal">
                    {task.expiresAt ? (
                      <DateTimeText value={task.expiresAt} withSeconds={false} />
                    ) : (
                      '-'
                    )}
                  </TableCell>
                  <TableCell className="max-w-sm whitespace-normal">
                    <div className="flex flex-wrap gap-2">
                      {(task.artifacts || []).map((artifact) => (
                        <Button
                          key={artifact.id}
                          size="sm"
                          variant="outline"
                          className="min-h-10"
                          onClick={() => void downloadArtifact(artifact)}
                          disabled={downloadingArtifactId === artifact.id}
                        >
                          {downloadingArtifactId === artifact.id
                            ? `${downloadLabel} ${artifact.format}...`
                            : `${downloadLabel} ${artifact.format}`}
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
