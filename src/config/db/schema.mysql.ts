import {
  boolean,
  index,
  int,
  longtext,
  mysqlTable,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from 'drizzle-orm/mysql-core';

// MySQL has no schema concept like Postgres. Keep a `table` alias to minimize diff with pg/sqlite schemas.
const table = mysqlTable;

// MySQL limits index length; use a safe default size for frequently indexed string columns.
const varchar191 = (name: string) => varchar(name, { length: 191 });

export const user = table(
  'user',
  {
    id: varchar191('id').primaryKey(),
    name: varchar191('name').notNull(),
    email: varchar191('email').notNull().unique(),
    emailVerified: boolean('email_verified').default(false).notNull(),
    image: text('image'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().onUpdateNow().notNull(),
    // Track first-touch acquisition channel (e.g. google, twitter, newsletter)
    utmSource: varchar('utm_source', { length: 100 }).notNull().default(''),
    ip: varchar('ip', { length: 45 }).notNull().default(''),
    locale: varchar('locale', { length: 20 }).notNull().default(''),
  },
  (table) => [
    // Search users by name in admin dashboard
    index('idx_user_name').on(table.name),
    // Order users by registration time for latest users list
    index('idx_user_created_at').on(table.createdAt),
  ]
);

export const session = table(
  'session',
  {
    id: varchar191('id').primaryKey(),
    expiresAt: timestamp('expires_at').notNull(),
    token: varchar191('token').notNull().unique(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().onUpdateNow().notNull(),
    ipAddress: varchar('ip_address', { length: 45 }),
    userAgent: text('user_agent'),
    userId: varchar191('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
  },
  (table) => [
    // Composite: Query user sessions and filter by expiration
    // Can also be used for: WHERE userId = ? (left-prefix)
    index('idx_session_user_expires').on(table.userId, table.expiresAt),
  ]
);

export const account = table(
  'account',
  {
    id: varchar191('id').primaryKey(),
    accountId: varchar191('account_id').notNull(),
    providerId: varchar('provider_id', { length: 50 }).notNull(),
    userId: varchar191('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    accessToken: text('access_token'),
    refreshToken: text('refresh_token'),
    idToken: text('id_token'),
    accessTokenExpiresAt: timestamp('access_token_expires_at'),
    refreshTokenExpiresAt: timestamp('refresh_token_expires_at'),
    scope: varchar('scope', { length: 255 }),
    password: text('password'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().onUpdateNow().notNull(),
  },
  (table) => [
    // Query all linked accounts for a user
    index('idx_account_user_id').on(table.userId),
    // Composite: OAuth login (most critical)
    // Can also be used for: WHERE providerId = ? (left-prefix)
    index('idx_account_provider_account').on(table.providerId, table.accountId),
  ]
);

export const verification = table(
  'verification',
  {
    id: varchar191('id').primaryKey(),
    identifier: varchar191('identifier').notNull(),
    value: text('value').notNull(),
    expiresAt: timestamp('expires_at').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().onUpdateNow().notNull(),
  },
  (table) => [
    // Find verification code by identifier (e.g., find code by email)
    index('idx_verification_identifier').on(table.identifier),
  ]
);

export const config = table('config', {
  name: varchar191('name').unique().notNull(),
  value: text('value'),
});

export const pricingPlan = table(
  'pricing_plan',
  {
    id: varchar191('id').primaryKey(),
    productId: varchar191('product_id').notNull(),
    groupName: varchar('group_name', { length: 50 }).notNull(),
    interval: varchar('interval', { length: 20 }).notNull(),
    currency: varchar('currency', { length: 10 }).notNull(),
    amount: int('amount').notNull(),
    originalAmount: int('original_amount'),
    creditsAmount: int('credits_amount').notNull().default(0),
    creditsValidDays: int('credits_valid_days').notNull().default(0),
    paymentProductId: varchar191('payment_product_id').notNull().default(''),
    paymentProviders: text('payment_providers').notNull(),
    isFeatured: boolean('is_featured').default(false).notNull(),
    enabled: boolean('enabled').default(true).notNull(),
    archived: boolean('archived').default(false).notNull(),
    sort: int('sort').default(0).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().onUpdateNow().notNull(),
  },
  (table) => [
    uniqueIndex('pricing_plan_product_id_unique').on(table.productId),
    index('idx_pricing_plan_group_enabled_sort').on(
      table.groupName,
      table.enabled,
      table.sort
    ),
    index('idx_pricing_plan_interval_enabled').on(table.interval, table.enabled),
  ]
);

export const pricingPlanLocale = table(
  'pricing_plan_locale',
  {
    id: varchar191('id').primaryKey(),
    planId: varchar191('plan_id')
      .notNull()
      .references(() => pricingPlan.id, { onDelete: 'cascade' }),
    locale: varchar('locale', { length: 10 }).notNull(),
    title: varchar('title', { length: 255 }).notNull().default(''),
    description: text('description').notNull(),
    label: varchar('label', { length: 255 }).notNull().default(''),
    featuresTitle: varchar('features_title', { length: 255 })
      .notNull()
      .default(''),
    features: longtext('features').notNull(),
    tip: text('tip').notNull(),
    productName: varchar('product_name', { length: 255 }).notNull().default(''),
    planName: varchar('plan_name', { length: 255 }).notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().onUpdateNow().notNull(),
  },
  (table) => [
    index('idx_pricing_plan_locale_plan').on(table.planId),
    index('idx_pricing_plan_locale_locale').on(table.locale),
  ]
);

export const pricingGroupCopy = table(
  'pricing_group_copy',
  {
    id: varchar191('id').primaryKey(),
    locale: varchar('locale', { length: 10 }).notNull(),
    groupName: varchar('group_name', { length: 50 }).notNull(),
    title: varchar('title', { length: 255 }).notNull().default(''),
    label: varchar('label', { length: 255 }).notNull().default(''),
    description: text('description').notNull(),
    sort: int('sort').default(0).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().onUpdateNow().notNull(),
  },
  (table) => [
    index('idx_pricing_group_copy_locale_group').on(table.locale, table.groupName),
  ]
);

export const pricingSectionCopy = table(
  'pricing_section_copy',
  {
    id: varchar191('id').primaryKey(),
    locale: varchar('locale', { length: 10 }).notNull(),
    title: varchar('title', { length: 255 }).notNull().default(''),
    description: text('description').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().onUpdateNow().notNull(),
  },
  (table) => [index('idx_pricing_section_copy_locale').on(table.locale)]
);

export const taxonomy = table(
  'taxonomy',
  {
    id: varchar191('id').primaryKey(),
    userId: varchar191('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    parentId: varchar191('parent_id'),
    slug: varchar191('slug').unique().notNull(),
    type: varchar('type', { length: 50 }).notNull(),
    title: varchar('title', { length: 255 }).notNull(),
    description: text('description'),
    image: text('image'),
    icon: varchar191('icon'),
    status: varchar('status', { length: 50 }).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().onUpdateNow().notNull(),
    deletedAt: timestamp('deleted_at'),
    sort: int('sort').default(0).notNull(),
  },
  (table) => [
    // Composite: Query taxonomies by type and status
    // Can also be used for: WHERE type = ? (left-prefix)
    index('idx_taxonomy_type_status').on(table.type, table.status),
  ]
);

export const post = table(
  'post',
  {
    id: varchar191('id').primaryKey(),
    userId: varchar191('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    parentId: varchar191('parent_id'),
    slug: varchar191('slug').unique().notNull(),
    type: varchar('type', { length: 50 }).notNull(),
    title: varchar('title', { length: 255 }),
    description: text('description'),
    image: text('image'),
    content: longtext('content'),
    categories: text('categories'),
    tags: text('tags'),
    authorName: varchar191('author_name'),
    authorImage: text('author_image'),
    status: varchar('status', { length: 50 }).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().onUpdateNow().notNull(),
    deletedAt: timestamp('deleted_at'),
    sort: int('sort').default(0).notNull(),
  },
  (table) => [
    // Composite: Query posts by type and status
    // Can also be used for: WHERE type = ? (left-prefix)
    index('idx_post_type_status').on(table.type, table.status),
  ]
);

export const order = table(
  'order',
  {
    id: varchar191('id').primaryKey(),
    orderNo: varchar191('order_no').unique().notNull(),
    userId: varchar191('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    userEmail: varchar191('user_email'), // checkout user email
    status: varchar('status', { length: 50 }).notNull(), // created, paid, failed
    amount: int('amount').notNull(), // checkout amount in cents
    currency: varchar('currency', { length: 10 }).notNull(), // checkout currency
    productId: varchar191('product_id'),
    paymentType: varchar('payment_type', { length: 50 }), // one_time, subscription
    paymentInterval: varchar('payment_interval', { length: 50 }), // day, week, month, year
    paymentProvider: varchar('payment_provider', { length: 50 }).notNull(),
    paymentSessionId: varchar191('payment_session_id'),
    checkoutInfo: text('checkout_info').notNull(), // checkout request info
    checkoutResult: text('checkout_result'), // checkout result
    paymentResult: text('payment_result'), // payment result
    discountCode: varchar191('discount_code'), // discount code
    discountAmount: int('discount_amount'), // discount amount in cents
    discountCurrency: varchar('discount_currency', { length: 10 }), // discount currency
    paymentEmail: varchar191('payment_email'), // actual payment email
    paymentAmount: int('payment_amount'), // actual payment amount
    paymentCurrency: varchar('payment_currency', { length: 10 }), // actual payment currency
    paidAt: timestamp('paid_at'), // paid at
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().onUpdateNow().notNull(),
    deletedAt: timestamp('deleted_at'),
    description: text('description'), // order description
    productName: varchar('product_name', { length: 255 }), // product name
    subscriptionId: varchar191('subscription_id'), // provider subscription id
    subscriptionResult: text('subscription_result'), // provider subscription result
    checkoutUrl: text('checkout_url'), // checkout url
    callbackUrl: text('callback_url'), // callback url, after handle callback
    creditsAmount: int('credits_amount'), // credits amount
    creditsValidDays: int('credits_valid_days'), // credits validity days
    planName: varchar191('plan_name'), // subscription plan name
    paymentProductId: varchar191('payment_product_id'), // payment product id
    invoiceId: varchar191('invoice_id'),
    invoiceUrl: text('invoice_url'),
    subscriptionNo: varchar191('subscription_no'), // order subscription no
    transactionId: varchar191('transaction_id'), // payment transaction id
    paymentUserName: varchar191('payment_user_name'), // payment user name
    paymentUserId: varchar191('payment_user_id'), // payment user id
  },
  (table) => [
    // Composite: Query user orders by status (most common)
    // Can also be used for: WHERE userId = ? (left-prefix)
    index('idx_order_user_status_payment_type').on(
      table.userId,
      table.status,
      table.paymentType
    ),
    // Composite: Prevent duplicate payments
    // Can also be used for: WHERE transactionId = ? (left-prefix)
    index('idx_order_transaction_provider').on(
      table.transactionId,
      table.paymentProvider
    ),
    // Order orders by creation time for listing
    index('idx_order_created_at').on(table.createdAt),
  ]
);

export const subscription = table(
  'subscription',
  {
    id: varchar191('id').primaryKey(),
    subscriptionNo: varchar191('subscription_no').unique().notNull(), // subscription no
    userId: varchar191('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    userEmail: varchar191('user_email'), // subscription user email
    status: varchar('status', { length: 50 }).notNull(), // subscription status
    paymentProvider: varchar('payment_provider', { length: 50 }).notNull(),
    subscriptionId: varchar191('subscription_id').notNull(), // provider subscription id
    subscriptionResult: text('subscription_result'), // provider subscription result
    productId: varchar191('product_id'), // product id
    description: text('description'), // subscription description
    amount: int('amount'), // subscription amount
    currency: varchar('currency', { length: 10 }), // subscription currency
    interval: varchar('interval', { length: 50 }), // subscription interval, day, week, month, year
    intervalCount: int('interval_count'), // subscription interval count
    trialPeriodDays: int('trial_period_days'), // subscription trial period days
    currentPeriodStart: timestamp('current_period_start'), // subscription current period start
    currentPeriodEnd: timestamp('current_period_end'), // subscription current period end
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().onUpdateNow().notNull(),
    deletedAt: timestamp('deleted_at'),
    planName: varchar191('plan_name'),
    billingUrl: text('billing_url'),
    productName: varchar('product_name', { length: 255 }), // subscription product name
    creditsAmount: int('credits_amount'), // subscription credits amount
    creditsValidDays: int('credits_valid_days'), // subscription credits valid days
    paymentProductId: varchar191('payment_product_id'), // subscription payment product id
    paymentUserId: varchar191('payment_user_id'), // subscription payment user id
    canceledAt: timestamp('canceled_at'), // subscription canceled apply at
    canceledEndAt: timestamp('canceled_end_at'), // subscription canceled end at
    canceledReason: text('canceled_reason'), // subscription canceled reason
    canceledReasonType: varchar('canceled_reason_type', { length: 50 }), // subscription canceled reason type
  },
  (table) => [
    // Composite: Query user's subscriptions by status (most common)
    // Can also be used for: WHERE userId = ? (left-prefix)
    index('idx_subscription_user_status_interval').on(
      table.userId,
      table.status,
      table.interval
    ),
    // Composite: Prevent duplicate subscriptions
    // Can also be used for: WHERE paymentProvider = ? (left-prefix)
    index('idx_subscription_provider_id').on(
      table.subscriptionId,
      table.paymentProvider
    ),
    // Order subscriptions by creation time for listing
    index('idx_subscription_created_at').on(table.createdAt),
  ]
);

export const credit = table(
  'credit',
  {
    id: varchar191('id').primaryKey(),
    userId: varchar191('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }), // user id
    userEmail: varchar191('user_email'), // user email
    orderNo: varchar191('order_no'), // payment order no
    subscriptionNo: varchar191('subscription_no'), // subscription no
    transactionNo: varchar191('transaction_no').unique().notNull(), // transaction no
    transactionType: varchar('transaction_type', { length: 50 }).notNull(), // transaction type, grant / consume
    transactionScene: varchar('transaction_scene', { length: 50 }), // transaction scene, payment / subscription / gift / award
    credits: int('credits').notNull(), // credits amount, n or -n
    remainingCredits: int('remaining_credits').notNull().default(0), // remaining credits amount
    description: text('description'), // transaction description
    expiresAt: timestamp('expires_at'), // transaction expires at
    status: varchar('status', { length: 50 }).notNull(), // transaction status
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().onUpdateNow().notNull(),
    deletedAt: timestamp('deleted_at'),
    consumedDetail: text('consumed_detail'), // consumed detail
    metadata: text('metadata'), // transaction metadata
  },
  (table) => [
    // Critical composite index for credit consumption (FIFO queue)
    // Query: WHERE userId = ? AND transactionType = 'grant' AND status = 'active'
    //        AND remainingCredits > 0 ORDER BY expiresAt
    // Can also be used for: WHERE userId = ? (left-prefix)
    index('idx_credit_consume_fifo').on(
      table.userId,
      table.status,
      table.transactionType,
      table.remainingCredits,
      table.expiresAt
    ),
    // Query credits by order number
    index('idx_credit_order_no').on(table.orderNo),
    // Query credits by subscription number
    index('idx_credit_subscription_no').on(table.subscriptionNo),
  ]
);

export const apikey = table(
  'apikey',
  {
    id: varchar191('id').primaryKey(),
    userId: varchar191('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    key: varchar191('key').notNull(),
    title: varchar191('title').notNull(),
    status: varchar('status', { length: 50 }).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().onUpdateNow().notNull(),
    deletedAt: timestamp('deleted_at'),
  },
  (table) => [
    // Composite: Query user's API keys by status
    // Can also be used for: WHERE userId = ? (left-prefix)
    index('idx_apikey_user_status').on(table.userId, table.status),
    // Composite: Validate active API key (most common for auth)
    // Can also be used for: WHERE key = ? (left-prefix)
    index('idx_apikey_key_status').on(table.key, table.status),
  ]
);

// RBAC Tables
export const role = table(
  'role',
  {
    id: varchar191('id').primaryKey(),
    name: varchar191('name').notNull().unique(), // admin, editor, viewer
    title: varchar191('title').notNull(),
    description: text('description'),
    status: varchar('status', { length: 50 }).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().onUpdateNow().notNull(),
    sort: int('sort').default(0).notNull(),
  },
  (table) => [
    // Query active roles
    index('idx_role_status').on(table.status),
  ]
);

export const permission = table(
  'permission',
  {
    id: varchar191('id').primaryKey(),
    code: varchar191('code').notNull().unique(), // admin.users.read, admin.posts.write
    resource: varchar('resource', { length: 50 }).notNull(), // users, posts, categories
    action: varchar('action', { length: 50 }).notNull(), // read, write, delete
    title: varchar191('title').notNull(),
    description: text('description'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().onUpdateNow().notNull(),
  },
  (table) => [
    // Composite: Query permissions by resource and action
    // Can also be used for: WHERE resource = ? (left-prefix)
    index('idx_permission_resource_action').on(table.resource, table.action),
  ]
);

export const rolePermission = table(
  'role_permission',
  {
    id: varchar191('id').primaryKey(),
    roleId: varchar191('role_id')
      .notNull()
      .references(() => role.id, { onDelete: 'cascade' }),
    permissionId: varchar191('permission_id')
      .notNull()
      .references(() => permission.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().onUpdateNow().notNull(),
    deletedAt: timestamp('deleted_at'),
  },
  (table) => [
    // Composite: Query permissions for a role
    // Can also be used for: WHERE roleId = ? (left-prefix)
    index('idx_role_permission_role_permission').on(
      table.roleId,
      table.permissionId
    ),
  ]
);

export const userRole = table(
  'user_role',
  {
    id: varchar191('id').primaryKey(),
    userId: varchar191('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    roleId: varchar191('role_id')
      .notNull()
      .references(() => role.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().onUpdateNow().notNull(),
    expiresAt: timestamp('expires_at'),
  },
  (table) => [
    // Composite: Query user's active roles (most critical for auth)
    // Can also be used for: WHERE userId = ? (left-prefix)
    index('idx_user_role_user_expires').on(table.userId, table.expiresAt),
  ]
);

export const aiTask = table(
  'ai_task',
  {
    id: varchar191('id').primaryKey(),
    userId: varchar191('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    mediaType: varchar('media_type', { length: 50 }).notNull(),
    provider: varchar('provider', { length: 50 }).notNull(),
    model: varchar191('model').notNull(),
    prompt: longtext('prompt').notNull(),
    options: longtext('options'),
    status: varchar('status', { length: 50 }).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().onUpdateNow().notNull(),
    deletedAt: timestamp('deleted_at'),
    taskId: varchar191('task_id'), // provider task id
    taskInfo: longtext('task_info'), // provider task info
    taskResult: longtext('task_result'), // provider task result
    costCredits: int('cost_credits').notNull().default(0),
    scene: varchar('scene', { length: 100 }).notNull().default(''),
    creditId: varchar191('credit_id'), // credit consumption record id
  },
  (table) => [
    // Composite: Query user's AI tasks by status
    // Can also be used for: WHERE userId = ? (left-prefix)
    index('idx_ai_task_user_media_type').on(table.userId, table.mediaType),
    // Composite: Query user's AI tasks by media type and provider
    // Can also be used for: WHERE mediaType = ? AND provider = ? (left-prefix)
    index('idx_ai_task_media_type_status').on(table.mediaType, table.status),
  ]
);

export const hotSource = table(
  'hot_source',
  {
    id: varchar191('id').primaryKey(),
    adapterKind: varchar('adapter_kind', { length: 50 })
      .notNull()
      .default('snapshot'),
    title: varchar191('title').notNull().default(''),
    description: text('description'),
    enabled: boolean('enabled').default(true).notNull(),
    baseUrl: text('base_url'),
    configJson: text('config_json').notNull(),
    sort: int('sort').notNull().default(0),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().onUpdateNow().notNull(),
    deletedAt: timestamp('deleted_at'),
  },
  (table) => [
    index('idx_hot_source_enabled_sort').on(table.enabled, table.sort),
  ]
);

export const hotRun = table(
  'hot_run',
  {
    id: varchar191('id').primaryKey(),
    sourceId: varchar191('source_id')
      .notNull()
      .references(() => hotSource.id, { onDelete: 'cascade' }),
    status: varchar('status', { length: 50 }).notNull().default('pending'),
    triggerType: varchar('trigger_type', { length: 50 })
      .notNull()
      .default('manual'),
    requestJson: text('request_json').notNull(),
    summaryJson: text('summary_json').notNull(),
    errorMessage: text('error_message'),
    startedAt: timestamp('started_at'),
    finishedAt: timestamp('finished_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().onUpdateNow().notNull(),
    deletedAt: timestamp('deleted_at'),
  },
  (table) => [
    index('idx_hot_run_source_status').on(table.sourceId, table.status),
    index('idx_hot_run_source_started').on(table.sourceId, table.startedAt),
  ]
);

export const hotRunEvent = table(
  'hot_run_event',
  {
    id: varchar191('id').primaryKey(),
    hotRunId: varchar191('hot_run_id')
      .notNull()
      .references(() => hotRun.id, { onDelete: 'cascade' }),
    sourceId: varchar191('source_id').notNull().default(''),
    backendRunId: varchar191('backend_run_id').notNull().default(''),
    node: varchar191('node').notNull().default(''),
    message: text('message').notNull(),
    payloadJson: text('payload_json').notNull(),
    occurredAt: timestamp('occurred_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().onUpdateNow().notNull(),
    deletedAt: timestamp('deleted_at'),
  },
  (table) => [
    index('idx_hot_run_event_hot_run').on(table.hotRunId, table.occurredAt),
    index('idx_hot_run_event_backend_run').on(table.backendRunId, table.occurredAt),
  ]
);

export const hotCheckpoint = table(
  'hot_checkpoint',
  {
    id: varchar191('id').primaryKey(),
    sourceId: varchar191('source_id')
      .notNull()
      .references(() => hotSource.id, { onDelete: 'cascade' }),
    checkpointJson: text('checkpoint_json').notNull(),
    updatedAt: timestamp('updated_at').defaultNow().onUpdateNow().notNull(),
    deletedAt: timestamp('deleted_at'),
  },
  (table) => [index('idx_hot_checkpoint_source').on(table.sourceId)]
);

export const hotItem = table(
  'hot_item',
  {
    id: varchar191('id').primaryKey(),
    sourceId: varchar191('source_id')
      .notNull()
      .references(() => hotSource.id, { onDelete: 'cascade' }),
    externalId: text('external_id').notNull(),
    canonicalUrl: text('canonical_url'),
    dayLabel: varchar('day_label', { length: 30 }).notNull().default(''),
    timeLabel: varchar('time_label', { length: 20 }).notNull().default(''),
    title: text('title').notNull(),
    summary: text('summary'),
    body: longtext('body'),
    quoted: text('quoted'),
    reason: text('reason'),
    publishedAt: timestamp('published_at'),
    author: varchar191('author').notNull().default(''),
    sourceName: varchar191('source_name').notNull().default(''),
    sourceHandle: varchar191('source_handle').notNull().default(''),
    badge: varchar('badge', { length: 50 }).notNull().default('精选'),
    score: int('score'),
    contentType: varchar('content_type', { length: 50 }).notNull().default('post'),
    tagsJson: text('tags_json').notNull(),
    metricsJson: text('metrics_json').notNull(),
    rawRefJson: text('raw_ref_json').notNull(),
    contentHash: varchar('content_hash', { length: 64 }).notNull().default(''),
    hasMedia: boolean('has_media').default(false).notNull(),
    status: varchar('status', { length: 50 }).notNull().default('published'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().onUpdateNow().notNull(),
    deletedAt: timestamp('deleted_at'),
  },
  (table) => [
    index('idx_hot_item_source_published').on(table.sourceId, table.publishedAt),
    index('idx_hot_item_status_published').on(table.status, table.publishedAt),
  ]
);

export const wechatUserSession = table(
  'wechat_user_session',
  {
    id: varchar191('id').primaryKey(),
    userId: varchar191('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    status: varchar('status', { length: 50 }).notNull(),
    token: varchar191('token'),
    cookiesEncrypted: longtext('cookies_encrypted').notNull(),
    cookieVersion: int('cookie_version').notNull().default(1),
    loginAccountName: varchar('login_account_name', { length: 255 })
      .notNull()
      .default(''),
    lastValidatedAt: timestamp('last_validated_at'),
    expiresAt: timestamp('expires_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().onUpdateNow().notNull(),
    deletedAt: timestamp('deleted_at'),
  },
  (table) => [
    index('idx_wx_session_user_status').on(table.userId, table.status),
    index('idx_wx_session_user_expires').on(table.userId, table.expiresAt),
  ]
);

export const wechatBoundAccount = table(
  'wechat_bound_account',
  {
    id: varchar191('id').primaryKey(),
    userId: varchar191('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    fakeid: varchar191('fakeid').notNull(),
    nickname: varchar('nickname', { length: 255 }).notNull().default(''),
    alias: varchar191('alias').notNull().default(''),
    avatar: text('avatar'),
    description: longtext('description'),
    isActive: boolean('is_active').default(true).notNull(),
    lastSyncedAt: timestamp('last_synced_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().onUpdateNow().notNull(),
    deletedAt: timestamp('deleted_at'),
  },
  (table) => [
    index('idx_wx_account_user_fakeid').on(table.userId, table.fakeid),
    index('idx_wx_account_user_active').on(table.userId, table.isActive),
  ]
);

export const wechatArticle = table(
  'wechat_article',
  {
    id: varchar191('id').primaryKey(),
    userId: varchar191('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    fakeid: varchar191('fakeid').notNull(),
    title: varchar('title', { length: 255 }).notNull(),
    author: varchar191('author').notNull().default(''),
    link: longtext('link').notNull(),
    linkHash: varchar191('link_hash').notNull().default(''),
    cover: text('cover'),
    digest: longtext('digest'),
    publishAt: timestamp('publish_at'),
    isOriginal: boolean('is_original').default(false).notNull(),
    isPaySubscribe: boolean('is_pay_subscribe').default(false).notNull(),
    articleStatus: varchar('article_status', { length: 50 })
      .notNull()
      .default(''),
    metadataJson: longtext('metadata_json'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().onUpdateNow().notNull(),
    deletedAt: timestamp('deleted_at'),
  },
  (table) => [
    index('idx_wx_article_user_fakeid_pub').on(
      table.userId,
      table.fakeid,
      table.publishAt
    ),
    index('idx_wx_article_user_link_hash').on(table.userId, table.linkHash),
  ]
);

export const wechatCredentials = table(
  'wechat_credentials',
  {
    id: varchar191('id').primaryKey(),
    userId: varchar191('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    fakeid: varchar191('fakeid').notNull(),
    credentialsEncrypted: longtext('credentials_encrypted').notNull(),
    status: varchar('status', { length: 50 }).notNull(),
    source: varchar('source', { length: 50 }).notNull().default(''),
    capturedAt: timestamp('captured_at'),
    lastValidatedAt: timestamp('last_validated_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().onUpdateNow().notNull(),
    deletedAt: timestamp('deleted_at'),
  },
  (table) => [
    index('idx_wx_cred_user_fakeid_status').on(
      table.userId,
      table.fakeid,
      table.status
    ),
  ]
);

export const wechatHelperPairing = table(
  'wechat_helper_pairing',
  {
    id: varchar191('id').primaryKey(),
    userId: varchar191('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    targetFakeid: varchar191('target_fakeid').notNull().default(''),
    status: varchar('status', { length: 50 }).notNull().default('pending'),
    tokenHash: varchar191('token_hash').notNull().default(''),
    deviceId: varchar191('device_id').notNull().default(''),
    helperVersion: varchar('helper_version', { length: 100 })
      .notNull()
      .default(''),
    helperMetaJson: longtext('helper_meta_json').notNull(),
    capturesEncrypted: longtext('captures_encrypted').notNull(),
    captureCount: int('capture_count').notNull().default(0),
    attachedAt: timestamp('attached_at'),
    lastSeenAt: timestamp('last_seen_at'),
    lastCaptureAt: timestamp('last_capture_at'),
    expiresAt: timestamp('expires_at'),
    errorMessage: longtext('error_message'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().onUpdateNow().notNull(),
    deletedAt: timestamp('deleted_at'),
  },
  (table) => [
    index('idx_wx_pairing_user_status').on(table.userId, table.status),
    index('idx_wx_pairing_user_expires').on(table.userId, table.expiresAt),
    index('idx_wx_pairing_token_hash').on(table.tokenHash),
  ]
);

export const wechatExportTask = table(
  'wechat_export_task',
  {
    id: varchar191('id').primaryKey(),
    userId: varchar191('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    status: varchar('status', { length: 50 }).notNull(),
    taskType: varchar('task_type', { length: 50 }).notNull().default('export'),
    selectedArticleCount: int('selected_article_count').notNull().default(0),
    successfulArticleCount: int('successful_article_count')
      .notNull()
      .default(0),
    failedArticleCount: int('failed_article_count').notNull().default(0),
    formatsJson: longtext('formats_json').notNull(),
    includeComments: boolean('include_comments').default(false).notNull(),
    includeMetadata: boolean('include_metadata').default(false).notNull(),
    payloadJson: longtext('payload_json').notNull(),
    resultManifestJson: longtext('result_manifest_json'),
    errorMessage: longtext('error_message'),
    workerLeaseUntil: timestamp('worker_lease_until'),
    costCredits: int('cost_credits').notNull().default(0),
    creditId: varchar191('credit_id').notNull().default(''),
    retentionDays: int('retention_days').notNull().default(7),
    expiresAt: timestamp('expires_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().onUpdateNow().notNull(),
    deletedAt: timestamp('deleted_at'),
  },
  (table) => [
    index('idx_wx_task_user_status_created').on(
      table.userId,
      table.status,
      table.createdAt
    ),
    index('idx_wx_task_status_lease').on(table.status, table.workerLeaseUntil),
  ]
);

export const wechatExportArtifact = table(
  'wechat_export_artifact',
  {
    id: varchar191('id').primaryKey(),
    taskId: varchar191('task_id')
      .notNull()
      .references(() => wechatExportTask.id, { onDelete: 'cascade' }),
    userId: varchar191('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    format: varchar('format', { length: 50 }).notNull(),
    storageProvider: varchar('storage_provider', { length: 50 })
      .notNull()
      .default(''),
    storageKey: varchar191('storage_key').notNull().default(''),
    downloadUrl: text('download_url'),
    fileName: varchar('file_name', { length: 255 }).notNull().default(''),
    fileSize: int('file_size').notNull().default(0),
    checksum: varchar191('checksum').notNull().default(''),
    expiresAt: timestamp('expires_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().onUpdateNow().notNull(),
    deletedAt: timestamp('deleted_at'),
  },
  (table) => [
    index('idx_wx_artifact_task_format').on(table.taskId, table.format),
    index('idx_wx_artifact_user_expires').on(table.userId, table.expiresAt),
  ]
);

export const chat = table(
  'chat',
  {
    id: varchar191('id').primaryKey(),
    userId: varchar191('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    status: varchar('status', { length: 50 }).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().onUpdateNow().notNull(),
    model: varchar191('model').notNull(),
    provider: varchar('provider', { length: 50 }).notNull(),
    title: varchar('title', { length: 255 }).notNull().default(''),
    parts: longtext('parts').notNull(),
    metadata: longtext('metadata'),
    content: longtext('content'),
  },
  (table) => [index('idx_chat_user_status').on(table.userId, table.status)]
);

export const chatMessage = table(
  'chat_message',
  {
    id: varchar191('id').primaryKey(),
    userId: varchar191('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    chatId: varchar191('chat_id')
      .notNull()
      .references(() => chat.id, { onDelete: 'cascade' }),
    status: varchar('status', { length: 50 }).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().onUpdateNow().notNull(),
    role: varchar('role', { length: 50 }).notNull(),
    parts: longtext('parts').notNull(),
    metadata: longtext('metadata'),
    model: varchar191('model').notNull(),
    provider: varchar('provider', { length: 50 }).notNull(),
  },
  (table) => [
    index('idx_chat_message_chat_id').on(table.chatId, table.status),
    index('idx_chat_message_user_id').on(table.userId, table.status),
  ]
);
