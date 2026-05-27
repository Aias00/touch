import { and, eq, isNull } from 'drizzle-orm';

import { db } from '@/core/db';
import { wechatCredentials } from '@/config/db/schema';

export type WechatCredentials = typeof wechatCredentials.$inferSelect;
export type NewWechatCredentials = typeof wechatCredentials.$inferInsert;
export type UpdateWechatCredentials = Partial<
  Omit<NewWechatCredentials, 'id' | 'createdAt'>
>;

export async function createWechatCredentials(
  newWechatCredentials: NewWechatCredentials
) {
  const [result] = await db()
    .insert(wechatCredentials)
    .values(newWechatCredentials)
    .returning();

  return result;
}

export async function findWechatCredentialsByUserIdAndFakeid(
  userId: string,
  fakeid: string
) {
  const [result] = await db()
    .select()
    .from(wechatCredentials)
    .where(
      and(
        eq(wechatCredentials.userId, userId),
        eq(wechatCredentials.fakeid, fakeid),
        isNull(wechatCredentials.deletedAt)
      )
    );

  return result;
}

export async function updateWechatCredentialsById(
  id: string,
  updateWechatCredentials: UpdateWechatCredentials
) {
  const [result] = await db()
    .update(wechatCredentials)
    .set(updateWechatCredentials)
    .where(eq(wechatCredentials.id, id))
    .returning();

  return result;
}
