'use client';

import { useEffect, useState } from 'react';
import { toast } from 'sonner';

import { Button } from '@/shared/components/ui/button';
import { Checkbox } from '@/shared/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/shared/components/ui/dialog';

const availableFormats = ['txt', 'json', 'markdown', 'excel', 'html', 'docx'];

export function ExportTaskDialog({
  articleIds,
  triggerLabel,
  allowEnhancedData = true,
  labels,
}: {
  articleIds: string[];
  triggerLabel: string;
  allowEnhancedData?: boolean;
  labels: {
    title: string;
    quote: string;
    submit: string;
    includeComments: string;
    includeMetadata: string;
    retentionDays: string;
    formats: string;
    quoteResult: string;
  };
}) {
  const [open, setOpen] = useState(false);
  const [formats, setFormats] = useState<string[]>(['markdown']);
  const [includeComments, setIncludeComments] = useState(false);
  const [includeMetadata, setIncludeMetadata] = useState(false);
  const [retentionDays, setRetentionDays] = useState(7);
  const [quoteCredits, setQuoteCredits] = useState<number | null>(null);
  const [errorMessage, setErrorMessage] = useState('');
  const [isRefreshingQuote, setIsRefreshingQuote] = useState(false);
  const [isCreatingTask, setIsCreatingTask] = useState(false);

  async function refreshQuote() {
    setIsRefreshingQuote(true);
    setErrorMessage('');

    try {
      const response = await fetch('/api/wechat-export/tasks/quote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          articleIds,
          formats,
          includeComments: allowEnhancedData ? includeComments : false,
          includeMetadata: allowEnhancedData ? includeMetadata : false,
          retentionDays,
        }),
      });
      const result = await response.json();
      if (result.code !== 0) {
        throw new Error(result.message || 'refresh quote failed');
      }

      setQuoteCredits(result.data?.quote?.costCredits || 0);
    } catch (error: any) {
      const nextErrorMessage = error?.message || 'refresh quote failed';
      setErrorMessage(nextErrorMessage);
      toast.error(nextErrorMessage);
    } finally {
      setIsRefreshingQuote(false);
    }
  }

  async function createTask() {
    setIsCreatingTask(true);
    setErrorMessage('');

    try {
      const response = await fetch('/api/wechat-export/tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          articleIds,
          formats,
          includeComments: allowEnhancedData ? includeComments : false,
          includeMetadata: allowEnhancedData ? includeMetadata : false,
          retentionDays,
        }),
      });
      const result = await response.json();
      if (result.code !== 0) {
        throw new Error(result.message || 'create task failed');
      }

      window.location.href = '/activity/wechat-export/tasks';
    } catch (error: any) {
      const nextErrorMessage = error?.message || 'create task failed';
      setErrorMessage(nextErrorMessage);
      toast.error(nextErrorMessage);
    } finally {
      setIsCreatingTask(false);
    }
  }

  useEffect(() => {
    if (open) {
      void refreshQuote();
    } else {
      setErrorMessage('');
    }
  }, [open]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button disabled={articleIds.length === 0}>{triggerLabel}</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{labels.title}</DialogTitle>
          <DialogDescription>
            {labels.quoteResult}: {quoteCredits ?? '-'}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 text-sm">
          {errorMessage ? (
            <div className="border-destructive/20 bg-destructive/10 text-destructive rounded-md border px-3 py-2 text-sm">
              {errorMessage}
            </div>
          ) : null}

          <div className="space-y-2">
            <p className="font-medium">{labels.formats}</p>
            <div className="grid grid-cols-2 gap-2">
              {availableFormats.map((format) => (
                <label key={format} className="flex items-center gap-2">
                  <Checkbox
                    checked={formats.includes(format)}
                    onCheckedChange={(checked) =>
                      setFormats((currentFormats) =>
                        checked
                          ? [...new Set([...currentFormats, format])]
                          : currentFormats.filter(
                              (currentFormat) => currentFormat !== format
                            )
                      )
                    }
                  />
                  <span>{format}</span>
                </label>
              ))}
            </div>
          </div>

          {allowEnhancedData ? (
            <>
              <label className="flex items-center gap-2">
                <Checkbox
                  checked={includeComments}
                  onCheckedChange={(checked) => setIncludeComments(!!checked)}
                />
                <span>{labels.includeComments}</span>
              </label>

              <label className="flex items-center gap-2">
                <Checkbox
                  checked={includeMetadata}
                  onCheckedChange={(checked) => setIncludeMetadata(!!checked)}
                />
                <span>{labels.includeMetadata}</span>
              </label>

              <label className="flex items-center gap-2">
                <span>{labels.retentionDays}</span>
                <select
                  value={retentionDays}
                  onChange={(event) =>
                    setRetentionDays(Number.parseInt(event.target.value, 10))
                  }
                  className="border-input bg-background rounded-md border px-3 py-2"
                >
                  <option value={7}>7</option>
                  <option value={30}>30</option>
                </select>
              </label>
            </>
          ) : null}

          <div className="flex gap-3">
            <Button
              variant="outline"
              onClick={refreshQuote}
              disabled={isRefreshingQuote || isCreatingTask}
            >
              {isRefreshingQuote ? `${labels.quote}...` : labels.quote}
            </Button>
            <Button
              onClick={createTask}
              disabled={formats.length === 0 || isRefreshingQuote || isCreatingTask}
            >
              {isCreatingTask ? `${labels.submit}...` : labels.submit}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
