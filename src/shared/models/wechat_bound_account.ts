import { and, desc, eq, isNull } from 'drizzle-orm';

import { db } from '@/core/db';
import { wechatBoundAccount } from '@/config/db/schema';

export type WechatBoundAccount = typeof wechatBoundAccount.$inferSelect;
export type NewWechatBoundAccount = typeof wechatBoundAccount.$inferInsert;
export type UpdateWechatBoundAccount = Partial<
  Omit<NewWechatBoundAccount, 'id' | 'createdAt'>
>;

export async function createWechatBoundAccount(
  newWechatBoundAccount: NewWechatBoundAccount
) {
  const [result] = await db()
    .insert(wechatBoundAccount)
    .values(newWechatBoundAccount)
    .returning();

  return result;
}

export async function findWechatBoundAccountByUserIdAndFakeid(
  userId: string,
  fakeid: string
) {
  const [result] = await db()
    .select()
    .from(wechatBoundAccount)
    .where(
      and(
        eq(wechatBoundAccount.userId, userId),
        eq(wechatBoundAccount.fakeid, fakeid),
        isNull(wechatBoundAccount.deletedAt)
      )
    );

  return result;
}

export async function getWechatBoundAccounts(userId: string) {
  return db()
    .select()
    .from(wechatBoundAccount)
    .where(
      and(
        eq(wechatBoundAccount.userId, userId),
        isNull(wechatBoundAccount.deletedAt)
      )
    )
    .orderBy(desc(wechatBoundAccount.updatedAt));
}

export async function updateWechatBoundAccountById(
  id: string,
  updateWechatBoundAccount: UpdateWechatBoundAccount
) {
  const [result] = await db()
    .update(wechatBoundAccount)
    .set(updateWechatBoundAccount)
    .where(eq(wechatBoundAccount.id, id))
    .returning();

  return result;
}
