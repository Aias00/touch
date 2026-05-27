# hot -> touch 整合设计

## 1. 目标

把 `/Users/aias/Work/github/hot` 现有的热点采集与调度能力，整合成 `touch` 产品内部的一条 `collector lane`，而不是继续作为一个独立对外产品存在。

整合后的职责分工：

- `hot`：负责采集、调度、标准化
- `touch`：负责前台展示、后台管理、用户体系、权限、任务入口

一句话定义：

`hot 负责“采”，touch 负责“管”和“看”。`

## 2. 为什么这样整合

### 不推荐的方向

#### 方向 A：继续双产品并行
- 用户需要理解两个系统
- 管理入口分裂
- 数据归属不统一

#### 方向 B：把 hot 全量重写成 Node 并入 touch
- 成本高
- 风险大
- 容易破坏当前已有采集能力

### 推荐方向

保留 `hot` 现有 Python/FastAPI 采集后端边界，把它降级为内部采集服务；`touch` 成为唯一对外产品与唯一管理后台。

## 3. 最终架构

### 对外产品形态

只有 `touch`：

- `/hot`
- `/hot/[slug]`
- `/hot/category/[slug]`
- `/activity/wechat-export/*`
- `/admin/hot/*`

### 内部组件

#### `touch` 主应用（Node / Next）
负责：

1. 用户与权限
2. 前台热点展示
3. 热点详情与深度观察稿
4. 后台采集源管理
5. 采集运行记录查看
6. 微信导出工作台
7. 积分、任务、文件留存

#### `hot` collector（Python / FastAPI）
负责：

1. source adapter registry
2. source discovery / hydrate / normalize
3. scheduler
4. checkpoint
5. 采集运行状态

## 4. 数据整合策略

### 推荐策略

短期采用：

- `hot` 继续采集
- 采集结果进入 `touch` 自己的数据库

也就是说：

- **采集能力保留**
- **数据归属统一**

### 不建议长期依赖的模式

当前 `/hot` 直接读取外部 `feed-snapshot.json` 只是过渡方案。

它的问题：

1. 数据不归 `touch` 管
2. 后台无法统一管理 source / runs / items
3. 无法自然接入权限、状态、任务体系

## 5. touch 中建议新增的热点数据表

以下为推荐的 **Phase 1 可落地表结构**。

### `hot_source`

采集源配置表。

字段建议：

1. `id`
2. `sourceId`
3. `adapterKind`
4. `title`
5. `description`
6. `enabled`
7. `baseUrl`
8. `seedUrlsJson`
9. `configJson`
10. `sort`
11. `createdAt`
12. `updatedAt`

约束建议：

- `sourceId` 唯一
- `adapterKind + enabled` 索引

### `hot_run`

每次采集运行记录。

字段建议：

1. `id`
2. `sourceId`
3. `status`
4. `triggerType`
5. `requestJson`
6. `summaryJson`
7. `errorMessage`
8. `startedAt`
9. `finishedAt`
10. `createdAt`
11. `updatedAt`

状态建议：

- `pending`
- `running`
- `completed`
- `failed`

### `hot_checkpoint`

每个 source 的增量同步游标。

字段建议：

1. `id`
2. `sourceId`
3. `checkpointJson`
4. `updatedAt`

### `hot_item`

热点主表。

字段建议：

1. `id`
2. `sourceId`
3. `externalId`
4. `canonicalUrl`
5. `title`
6. `summary`
7. `body`
8. `quoted`
9. `reason`
10. `publishedAt`
11. `author`
12. `sourceName`
13. `sourceHandle`
14. `badge`
15. `score`
16. `contentType`
17. `tagsJson`
18. `metricsJson`
19. `rawRefJson`
20. `contentHash`
21. `hasMedia`
22. `status`
23. `createdAt`
24. `updatedAt`

唯一约束建议：

- `sourceId + externalId`

索引建议：

1. `publishedAt desc`
2. `sourceId + publishedAt`
3. `status + publishedAt`

### `hot_item_media`

可选表。若要做热点卡片封面、变体和媒体资产管理，则建议单独拆表。

字段建议：

1. `id`
2. `hotItemId`
3. `mediaType`
4. `originalUrl`
5. `coverUrl`
6. `thumbUrl`
7. `mimeType`
8. `width`
9. `height`
10. `createdAt`

### `hot_item_linkage`

可选表。用于把热点条目与 `wechat_article`、本地深度稿、外部资源做关系挂接。

字段建议：

1. `id`
2. `hotItemId`
3. `linkType`
4. `targetId`
5. `targetUrl`
6. `createdAt`

用途：

1. 关联公众号文章
2. 关联本地深度观察稿
3. 关联其他外部资源

## 6. 数据写入协议

推荐按阶段做。

### Phase 1：snapshot 导入

先不让 `hot` 实时写 `touch` DB`，先通过导入脚本完成数据入库。

流程：

1. `hot` 继续更新 `feed-snapshot.json`
2. `touch` 提供导入脚本
3. 导入脚本读取 snapshot
4. 标准化后 upsert 到 `hot_item`

优点：

1. 快
2. 风险低
3. 不需要立刻处理跨服务写库鉴权

### Phase 2：collector 直接写入 touch

等 Phase 1 跑稳，再把 `hot` 采集完成后的结果直接写入 `touch`。

这一步有两种可选协议：

#### 协议 A：共享数据库直写
- `hot` 直接写 `touch` DB`

优点：
- 简单
- 快

缺点：
- 强耦合

#### 协议 B：内部 HTTP API
- `hot` 调 `touch` 内部接口写入

建议接口：

1. `POST /api/internal/hot/items/batch`
2. `POST /api/internal/hot/runs`
3. `POST /api/internal/hot/checkpoints`

优点：
- 服务边界清晰
- 更适合后续生产化

缺点：
- 多一层接口和鉴权

推荐：

- 本地开发先用 A
- 正式生产化再升级到 B

## 7. 导入脚本设计

建议新增：

1. `scripts/hot-import-snapshot.ts`
2. `pnpm hot:import`

行为：

1. 读取 `HOT_FEED_SNAPSHOT_PATH`
2. 若未设置，则优先读：
   - `./.data/hot-feed-snapshot.json`
   - 其次回退 `../hot/dist/feed-snapshot.json`
3. 校验 JSON 结构
4. 标准化字段
5. 批量 upsert `hot_item`
6. 可选更新 `hot_source` 中的 snapshot source 元数据

支持参数：

1. `--source-id`
2. `--file`
3. `--dry-run`
4. `--clear-before-import`

## 8. /hot 页面读取策略

### 当前过渡态

`/hot` 直接读取 snapshot 文件。

### 推荐目标态

`/hot` 优先读取 `touch` 数据库中的 `hot_item`。

查询能力建议：

1. `q`
2. `source`
3. `tag`
4. `date_from`
5. `date_to`
6. `sort=publishedAt|score`
7. `dir=desc|asc`
8. `page`
9. `limit`

## 9. 后台管理页设计

建议在 `touch` 后台增加一组热点管理页。

### `/admin/hot/sources`

管理采集源。

支持：

1. 查看 source 列表
2. 启用/禁用
3. 编辑 title/description/baseUrl/seedUrls
4. 手动触发采集

### `/admin/hot/runs`

查看采集运行记录。

支持：

1. source 维度筛选
2. 状态筛选
3. 看 summary
4. 看 error
5. 查看开始/结束时间

### `/admin/hot/items`

查看已入库热点条目。

支持：

1. 搜索
2. 标签筛选
3. 来源筛选
4. 查看原始链接
5. 挂接到深度稿或公众号文章

### `/admin/hot/settings`

采集调度与展示策略。

支持：

1. 是否启用自动导入
2. 导入频率
3. 列表页默认排序
4. 热点保留周期

## 10. 前台产品流

### `/hot`

职责：

1. 展示热点流
2. 支持搜索/筛选
3. 支持按天归档浏览
4. 给用户一个“第一次接触”的入口

### `/hot/[slug]`

职责：

1. 承接深度整理过的内容
2. 展示热点摘要
3. 展示来源与发布时间
4. 展示相关公众号文章
5. 提供进一步带走内容的入口

### `/hot` 与 `/activity/wechat-export` 的关系

前者负责：
- 发现

后者负责：
- 采集
- 导出
- 复用

## 11. 与微信公众号导出的联动

这是后续非常关键的一层。

建议增加：

1. 在热点条目上挂：
   - `相关公众号文章`
2. 支持：
   - `加入微信导出`
3. 热点详情页可以展示：
   - 相关公众号原文
   - 已导出状态
   - 可直接进入工作台

最终形成链路：

1. 看热点
2. 找原文
3. 采文章
4. 导出
5. 归档

## 12. 推荐实施顺序

### Phase 1

1. 在 `touch` 中定义热点表结构
2. 增加 snapshot 导入脚本
3. 让 `/hot` 改成读 `touch` 数据库

### Phase 2

1. 后台做 `source / runs / items` 管理页
2. 增加手动触发采集入口

### Phase 3

1. `hot` 采集结果直接写入 `touch`
2. 增加调度状态和 checkpoint 管理

### Phase 4

1. 做热点 -> 微信导出联动
2. 做热点详情里的关联内容体系

## 13. 当前建议

下一步最适合直接落代码的是：

1. `touch` 热点表结构
2. `hot:import` 导入脚本
3. `/hot` 切 DB 读取

这样你会得到第一条真正稳定的整合闭环：

- `hot` 更新 snapshot
- `touch` 导入 snapshot
- `/hot` 展示统一数据
- 后面再逐步把 collector 和后台管理接上
