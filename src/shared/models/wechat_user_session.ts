import { and, desc, eq, isNull } from 'drizzle-orm';

import { db } from '@/core/db';
import { wechatUserSession } from '@/config/db/schema';

export type WechatUserSession = typeof wechatUserSession.$inferSelect;
export type NewWechatUserSession = typeof wechatUserSession.$inferInsert;
export type UpdateWechatUserSession = Partial<
  Omit<NewWechatUserSession, 'id' | 'createdAt'>
>;

export async function createWechatUserSession(
  newWechatUserSession: NewWechatUserSession
) {
  const [result] = await db()
    .insert(wechatUserSession)
    .values(newWechatUserSession)
    .returning();

  return result;
}

export async function findWechatUserSessionById(id: string) {
  const [result] = await db()
    .select()
    .from(wechatUserSession)
    .where(eq(wechatUserSession.id, id));

  return result;
}

export async function findLatestWechatUserSessionByUserId(userId: string) {
  const [result] = await db()
    .select()
    .from(wechatUserSession)
    .where(
      and(
        eq(wechatUserSession.userId, userId),
        isNull(wechatUserSession.deletedAt)
      )
    )
    .orderBy(desc(wechatUserSession.createdAt));

  return result;
}

export async function updateWechatUserSessionById(
  id: string,
  updateWechatUserSession: UpdateWechatUserSession
) {
  const [result] = await db()
    .update(wechatUserSession)
    .set(updateWechatUserSession)
    .where(eq(wechatUserSession.id, id))
    .returning();

  return result;
}
