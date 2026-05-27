'use client';

import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { toast } from 'sonner';

import { Link, usePathname, useRouter } from '@/core/i18n/navigation';
import { ExportTaskDialog } from '@/shared/blocks/wechat-export/export-task-dialog';
import { Pagination } from '@/shared/blocks/common/pagination';
import { Checkbox } from '@/shared/components/ui/checkbox';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/shared/components/ui/card';
import { Button } from '@/shared/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/shared/components/ui/table';
import { Input } from '@/shared/components/ui/input';

interface WechatArticleRow {
  id: string;
  fakeid: string;
  articleStatus: string;
  accountName: string;
  title: string;
  author: string;
  publishAt: string;
}

export function ArticleTable({
  title,
  description,
  emptyMessage,
  selectedLabel,
  createTaskLabel,
  searchLabel,
  searchPlaceholder,
  searchButtonLabel,
  clearSearchLabel,
  manageAccountsLabel,
  directLinkTitle,
  directLinkDescription,
  directLinkPlaceholder,
  addLinkLabel,
  directLinkAccountLabel,
  allowEnhancedData = true,
  boundAccounts,
  currentFakeid,
  currentKeyword,
  accountFilterLabel,
  allAccountsLabel,
  syncedSectionTitle,
  syncedSectionDescription,
  syncedEmptyMessage,
  directLinkSectionTitle,
  directLinkSectionDescription,
  directLinkEmptyMessage,
  page,
  limit,
  total,
  initialSyncedArticles,
  initialDirectLinkArticles,
}: {
  title: string;
  description: string;
  emptyMessage: string;
  selectedLabel: string;
  createTaskLabel: string;
  searchLabel: string;
  searchPlaceholder: string;
  searchButtonLabel: string;
  clearSearchLabel: string;
  manageAccountsLabel: string;
  directLinkTitle: string;
  directLinkDescription: string;
  directLinkPlaceholder: string;
  addLinkLabel: string;
  directLinkAccountLabel: string;
  allowEnhancedData?: boolean;
  boundAccounts: Array<{ fakeid: string; nickname: string }>;
  currentFakeid: string;
  currentKeyword: string;
  accountFilterLabel: string;
  allAccountsLabel: string;
  syncedSectionTitle: string;
  syncedSectionDescription: string;
  syncedEmptyMessage: string;
  directLinkSectionTitle: string;
  directLinkSectionDescription: string;
  directLinkEmptyMessage: string;
  page: number;
  limit: number;
  total: number;
  initialSyncedArticles: WechatArticleRow[];
  initialDirectLinkArticles: WechatArticleRow[];
}) {
  const [selectedArticleIds, setSelectedArticleIds] = useState<string[]>([]);
  const [syncedArticles, setSyncedArticles] = useState(initialSyncedArticles);
  const [directLinkArticles, setDirectLinkArticles] = useState(
    initialDirectLinkArticles
  );
  const [totalCount, setTotalCount] = useState(total);
  const [directLink, setDirectLink] = useState('');
  const [keyword, setKeyword] = useState(currentKeyword);
  const [addingLink, setAddingLink] = useState(false);
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();

  const accountNameMap = useMemo(
    () =>
      Object.fromEntries(
        boundAccounts.map((account) => [account.fakeid, account.nickname])
      ),
    [boundAccounts]
  );

  useEffect(() => {
    setSyncedArticles(initialSyncedArticles);
    setDirectLinkArticles(initialDirectLinkArticles);
    setTotalCount(total);
    setKeyword(currentKeyword);
    setSelectedArticleIds([]);
  }, [
    initialSyncedArticles,
    initialDirectLinkArticles,
    total,
    currentKeyword,
    currentFakeid,
  ]);

  function changeFakeidFilter(nextFakeid: string) {
    const params = new URLSearchParams(searchParams.toString());
    if (!nextFakeid || nextFakeid === 'all') {
      params.delete('fakeid');
    } else {
      params.set('fakeid', nextFakeid);
    }
    params.set('page', '1');
    router.push(
      `${pathname}${params.toString().length > 0 ? `?${params.toString()}` : ''}`
    );
  }

  function submitKeywordSearch() {
    const params = new URLSearchParams(searchParams.toString());
    const nextKeyword = keyword.trim();
    if (nextKeyword) {
      params.set('keyword', nextKeyword);
    } else {
      params.delete('keyword');
    }
    params.set('page', '1');
    router.push(
      `${pathname}${params.toString().length > 0 ? `?${params.toString()}` : ''}`
    );
  }

  function clearKeywordSearch() {
    setKeyword('');
    const params = new URLSearchParams(searchParams.toString());
    params.delete('keyword');
    params.set('page', '1');
    router.push(
      `${pathname}${params.toString().length > 0 ? `?${params.toString()}` : ''}`
    );
  }

  async function addDirectLinkArticle() {
    if (!directLink.trim()) {
      toast.error('please enter a WeChat article link');
      return;
    }

    setAddingLink(true);
    try {
      const response = await fetch('/api/wechat-export/articles', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ url: directLink }),
      });
      const result = await response.json();
      if (result.code !== 0 || !result.data?.article) {
        throw new Error(result.message || 'add article link failed');
      }

      const nextArticle = {
        id: result.data.article.id,
        fakeid: result.data.article.fakeid,
        articleStatus: result.data.article.articleStatus,
        accountName: (() => {
          try {
            const metadata = result.data.article.metadataJson
              ? JSON.parse(result.data.article.metadataJson)
              : {};
            return String(metadata.accountName || '');
          } catch {
            return '';
          }
        })(),
        title: result.data.article.title,
        author: result.data.article.author,
        publishAt: result.data.article.publishAt
          ? new Date(result.data.article.publishAt).toISOString()
          : '',
      };

      setDirectLinkArticles((currentArticles) => {
        const withoutDuplicate = currentArticles.filter(
          (article) => article.id !== nextArticle.id
        );
        return [nextArticle, ...withoutDuplicate];
      });
      setSelectedArticleIds((currentArticleIds) => [
        ...new Set([nextArticle.id, ...currentArticleIds]),
      ]);
      setTotalCount((currentTotalCount) => currentTotalCount + 1);
      setDirectLink('');
      toast.success('article link added');
    } catch (error: any) {
      toast.error(error?.message || 'add article link failed');
    } finally {
      setAddingLink(false);
    }
  }

  function renderArticleRows(rows: WechatArticleRow[]) {
    return rows.map((article) => (
      <TableRow key={article.id}>
        <TableCell>
          <Checkbox
            checked={selectedArticleIds.includes(article.id)}
            onCheckedChange={(checked) =>
              setSelectedArticleIds((currentArticleIds) =>
                checked
                  ? [...new Set([...currentArticleIds, article.id])]
                  : currentArticleIds.filter(
                      (currentArticleId) => currentArticleId !== article.id
                    )
              )
            }
          />
        </TableCell>
        <TableCell>
          {article.articleStatus === 'direct_link'
            ? article.accountName || directLinkAccountLabel
            : accountNameMap[article.fakeid] || article.fakeid}
        </TableCell>
        <TableCell className="max-w-xl whitespace-normal">{article.title}</TableCell>
        <TableCell>{article.author}</TableCell>
        <TableCell>{article.publishAt}</TableCell>
      </TableRow>
    ));
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-3">
          <p className="text-sm font-medium">{directLinkTitle}</p>
          <p className="text-muted-foreground text-sm">{directLinkDescription}</p>
          <div className="flex gap-3">
            <Input
              value={directLink}
              onChange={(event) => setDirectLink(event.target.value)}
              placeholder={directLinkPlaceholder}
            />
            <Button onClick={addDirectLinkArticle} disabled={addingLink}>
              {addingLink ? `${addLinkLabel}...` : addLinkLabel}
            </Button>
          </div>
        </div>

        <div className="space-y-3">
          <p className="text-sm font-medium">{searchLabel}</p>
          <div className="flex gap-3">
            <Input
              value={keyword}
              onChange={(event) => setKeyword(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  submitKeywordSearch();
                }
              }}
              placeholder={searchPlaceholder}
            />
            <Button variant="outline" onClick={submitKeywordSearch}>
              {searchButtonLabel}
            </Button>
            {currentKeyword ? (
              <Button variant="ghost" onClick={clearKeywordSearch}>
                {clearSearchLabel}
              </Button>
            ) : null}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <span className="text-muted-foreground text-sm">
            {selectedLabel}: {selectedArticleIds.length}
          </span>
          <div className="flex items-center gap-2">
            <span className="text-muted-foreground text-sm">
              {accountFilterLabel}
            </span>
            <Select
              value={currentFakeid || 'all'}
              onValueChange={changeFakeidFilter}
            >
              <SelectTrigger className="w-56">
                <SelectValue placeholder={allAccountsLabel} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{allAccountsLabel}</SelectItem>
                {boundAccounts.map((account) => (
                  <SelectItem key={account.fakeid} value={account.fakeid}>
                    {account.nickname}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <ExportTaskDialog
            articleIds={selectedArticleIds}
            triggerLabel={createTaskLabel}
            allowEnhancedData={allowEnhancedData}
            labels={{
              title: 'Create export task',
              quote: 'Refresh quote',
              submit: 'Create task',
              includeComments: 'Include comments and replies',
              includeMetadata: 'Include read / like / share metadata',
              retentionDays: 'Retention days',
              formats: 'Formats',
              quoteResult: 'Estimated credits',
            }}
          />
          <div className="text-muted-foreground text-sm">
            <Link href="/activity/wechat-export/accounts">
              {manageAccountsLabel}
            </Link>
          </div>
        </div>

        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Select</TableHead>
              <TableHead>Account</TableHead>
              <TableHead>Title</TableHead>
              <TableHead>Author</TableHead>
              <TableHead>Publish time</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {directLinkArticles.length > 0 ? (
              <>
                <TableRow>
                  <TableCell colSpan={5} className="bg-muted/20 py-3">
                    <div className="space-y-1">
                      <div className="font-medium">{directLinkSectionTitle}</div>
                      <div className="text-muted-foreground text-sm">
                        {directLinkSectionDescription}
                      </div>
                    </div>
                  </TableCell>
                </TableRow>
                {renderArticleRows(directLinkArticles)}
              </>
            ) : (
              <TableRow>
                <TableCell colSpan={5} className="text-muted-foreground py-6">
                  {directLinkEmptyMessage}
                </TableCell>
              </TableRow>
            )}
            {syncedArticles.length > 0 ? (
              <>
                <TableRow>
                  <TableCell colSpan={5} className="bg-muted/20 py-3">
                    <div className="space-y-1">
                      <div className="font-medium">{syncedSectionTitle}</div>
                      <div className="text-muted-foreground text-sm">
                        {syncedSectionDescription}
                      </div>
                    </div>
                  </TableCell>
                </TableRow>
                {renderArticleRows(syncedArticles)}
              </>
            ) : (
              <TableRow>
                <TableCell colSpan={5} className="text-muted-foreground py-6">
                  {syncedEmptyMessage}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>

        {totalCount > 0 ? (
          <Pagination total={totalCount} limit={limit} page={page} />
        ) : null}
      </CardContent>
    </Card>
  );
}
