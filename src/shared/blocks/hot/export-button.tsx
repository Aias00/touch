'use client';

import { Download } from 'lucide-react';

import { ExportDialog } from '@/shared/blocks/hot/export-dialog';

export function ExportButton({
  itemId,
  triggerLabel,
  title,
  description,
  submitLabel,
  cancelLabel,
}: {
  itemId: string;
  triggerLabel: string;
  title: string;
  description: string;
  submitLabel: string;
  cancelLabel: string;
}) {
  return (
    <ExportDialog
      itemIds={[itemId]}
      triggerLabel={triggerLabel}
      labels={{
        title,
        description,
        submit: submitLabel,
        cancel: cancelLabel,
      }}
    />
  );
}
