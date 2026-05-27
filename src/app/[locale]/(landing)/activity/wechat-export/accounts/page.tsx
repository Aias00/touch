import { getTranslations } from 'next-intl/server';

import { PERMISSIONS } from '@/core/rbac';
import { Empty } from '@/shared/blocks/common';
import { CredentialCapturePanel } from '@/shared/blocks/wechat-export/credential-capture-panel';
import { AccountSearch } from '@/shared/blocks/wechat-export/account-search';
import { CredentialForm } from '@/shared/blocks/wechat-export/credential-form';
import { getWechatBoundAccounts } from '@/shared/models/wechat_bound_account';
import { getUserInfo } from '@/shared/models/user';
import { getWechatArticleCountsByFakeidForUser } from '@/shared/services/wechat/articles';
import { getWechatCredentialsSummary } from '@/shared/services/wechat/credentials';
import { hasPermission } from '@/shared/services/rbac';

export default async function WechatExportAccountsPage() {
  const user = await getUserInfo();
  if (!user) {
    return <Empty message="no auth, please sign in" />;
  }

  const t = await getTranslations('activity.wechat-export.accounts');
  const canUseEnhancedData = await hasPermission(
    user.id,
    PERMISSIONS.ADMIN_ACCESS
  );
  const [boundAccounts, articleCountsByFakeid] = await Promise.all([
    getWechatBoundAccounts(user.id),
    getWechatArticleCountsByFakeidForUser(user.id),
  ]);
  const credentialSummaries = await Promise.all(
    boundAccounts.map(async (account: (typeof boundAccounts)[number]) => ({
      fakeid: account.fakeid,
      summary: await getWechatCredentialsSummary(user.id, account.fakeid),
    }))
  );
  const credentialSummaryByFakeid = Object.fromEntries(
    credentialSummaries.map(({ fakeid, summary }) => [fakeid, summary])
  );

  return (
    <div className="space-y-6">
      <AccountSearch
        title={t('title')}
        description={t('description')}
        showCredentialColumns={canUseEnhancedData}
        initialBoundAccounts={boundAccounts.map(
          (account: (typeof boundAccounts)[number]) => ({
            ...account,
            articleCount: articleCountsByFakeid[String(account.fakeid)] || 0,
            lastSyncedAt: account.lastSyncedAt
              ? new Date(account.lastSyncedAt).toISOString()
              : '',
            credentialReady:
              credentialSummaryByFakeid[String(account.fakeid)]?.ready || false,
            credentialSource:
              credentialSummaryByFakeid[String(account.fakeid)]?.source || '',
            credentialCapturedAt: credentialSummaryByFakeid[String(account.fakeid)]
              ?.capturedAt
              ? new Date(
                  credentialSummaryByFakeid[String(account.fakeid)].capturedAt
                ).toISOString()
              : '',
          })
        )}
        labels={{
          searchPlaceholder: t('search_placeholder'),
          search: t('search'),
          bind: t('bind'),
          sync: t('sync'),
          status: t('status'),
          syncing: t('syncing'),
          cooldown: t('cooldown'),
          syncCompleted: t('sync_completed'),
          resumable: t('resumable'),
          progress: t('progress'),
          processed: t('processed'),
          retryInPrefix: t('retry_in_prefix'),
          resumeHint: t('resume_hint'),
          neverSynced: t('never_synced'),
          articleCount: t('article_count'),
          lastSyncedAt: t('last_synced_at'),
          credential: t('credential'),
          credentialUpdatedAt: t('credential_updated_at'),
          credentialMissing: t('credential_missing'),
          credentialActive: t('credential_active'),
          credentialSourcePrefix: t('credential_source_prefix'),
          historyAvailable: t('history_available'),
          syncTimeUnknown: t('sync_time_unknown'),
        }}
      />
      {canUseEnhancedData ? (
        <>
          <CredentialForm
            accounts={boundAccounts.map((account: (typeof boundAccounts)[number]) => ({
              fakeid: account.fakeid,
              nickname: account.nickname,
            }))}
            labels={{
              title: t('credentials_title'),
              placeholder: t('credentials_placeholder'),
              save: t('save_credentials'),
              selectPlaceholder: t('credentials_select_placeholder'),
              helperTitle: t('credentials_helper_title'),
              helperText: t('credentials_helper_text'),
              fieldsHint: t('credentials_fields_hint'),
            }}
          />
          <CredentialCapturePanel
            accounts={boundAccounts.map((account: (typeof boundAccounts)[number]) => ({
              fakeid: account.fakeid,
              nickname: account.nickname,
            }))}
            labels={{
              title: t('capture_title'),
              description: t('capture_description'),
              pairTitle: t('capture_pair_title'),
              pairDescription: t('capture_pair_description'),
              pairTargetLabel: t('capture_pair_target_label'),
              pairCreate: t('capture_pair_create'),
              pairRefresh: t('capture_pair_refresh'),
              pairCodeLabel: t('capture_pair_code_label'),
              pairCommandLabel: t('capture_pair_command_label'),
              pairStatusLabel: t('capture_pair_status_label'),
              pairStatusPending: t('capture_pair_status_pending'),
              pairStatusAttached: t('capture_pair_status_attached'),
              pairStatusCaptured: t('capture_pair_status_captured'),
              pairStatusCompleted: t('capture_pair_status_completed'),
              pairStatusExpired: t('capture_pair_status_expired'),
              pairStatusFailed: t('capture_pair_status_failed'),
              pairAttachedAt: t('capture_pair_attached_at'),
              pairLastCaptureAt: t('capture_pair_last_capture_at'),
              pairExpiresAt: t('capture_pair_expires_at'),
              wxdownService: t('capture_wxdown'),
              wsUrl: t('capture_ws_url'),
              advancedSettings: t('capture_advanced_settings'),
              downloadHelper: t('capture_download_helper'),
              connectionLabel: t('capture_connection_label'),
              statusIdle: t('capture_status_idle'),
              statusConnecting: t('capture_status_connecting'),
              statusConnected: t('capture_status_connected'),
              statusError: t('capture_status_error'),
              stepTitle: t('capture_step_title'),
              stepDownload: t('capture_step_download'),
              stepStart: t('capture_step_start'),
              stepOpen: t('capture_step_open'),
              stepImport: t('capture_step_import'),
              helperTip: t('capture_helper_tip'),
              startMonitor: t('capture_start'),
              stopMonitor: t('capture_stop'),
              importCredential: t('capture_import'),
              valid: t('capture_valid'),
              expired: t('capture_expired'),
              capturedList: t('capture_list'),
              savedHint: t('capture_saved_hint'),
            }}
          />
        </>
      ) : null}
    </div>
  );
}
