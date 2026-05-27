import { and, count, desc, eq, isNull } from 'drizzle-orm';

import { db } from '@/core/db';
import { wechatArticle } from '@/config/db/schema';

export type WechatArticle = typeof wechatArticle.$inferSelect;
export type NewWechatArticle = typeof wechatArticle.$inferInsert;
export type UpdateWechatArticle = Partial<Omit<NewWechatArticle, 'id' | 'createdAt'>>;

export async function createWechatArticle(newWechatArticle: NewWechatArticle) {
  const [result] = await db()
    .insert(wechatArticle)
    .values(newWechatArticle)
    .returning();

  return result;
}

export async function findWechatArticleById(id: string) {
  const [result] = await db()
    .select()
    .from(wechatArticle)
    .where(eq(wechatArticle.id, id));

  return result;
}

export async function getWechatArticles({
  userId,
  fakeid,
  page = 1,
  limit = 30,
}: {
  userId: string;
  fakeid?: string;
  page?: number;
  limit?: number;
}) {
  return db()
    .select()
    .from(wechatArticle)
    .where(
      and(
        eq(wechatArticle.userId, userId),
        fakeid ? eq(wechatArticle.fakeid, fakeid) : undefined,
        isNull(wechatArticle.deletedAt)
      )
    )
    .orderBy(desc(wechatArticle.publishAt), desc(wechatArticle.createdAt))
    .limit(limit)
    .offset((page - 1) * limit);
}

export async function getWechatArticlesCount({
  userId,
  fakeid,
}: {
  userId: string;
  fakeid?: string;
}) {
  const [result] = await db()
    .select({ count: count() })
    .from(wechatArticle)
    .where(
      and(
        eq(wechatArticle.userId, userId),
        fakeid ? eq(wechatArticle.fakeid, fakeid) : undefined,
        isNull(wechatArticle.deletedAt)
      )
    );

  return result?.count || 0;
}

export async function updateWechatArticleById(
  id: string,
  updateWechatArticle: UpdateWechatArticle
) {
  const [result] = await db()
    .update(wechatArticle)
    .set(updateWechatArticle)
    .where(eq(wechatArticle.id, id))
    .returning();

  return result;
}
