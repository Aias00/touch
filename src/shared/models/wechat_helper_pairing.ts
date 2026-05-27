import { and, desc, eq, isNull } from 'drizzle-orm';

import { db } from '@/core/db';
import { wechatHelperPairing } from '@/config/db/schema';

export type WechatHelperPairing = typeof wechatHelperPairing.$inferSelect;
export type NewWechatHelperPairing = typeof wechatHelperPairing.$inferInsert;
export type UpdateWechatHelperPairing = Partial<
  Omit<NewWechatHelperPairing, 'id' | 'createdAt'>
>;

export async function createWechatHelperPairing(
  newWechatHelperPairing: NewWechatHelperPairing
) {
  const [result] = await db()
    .insert(wechatHelperPairing)
    .values(newWechatHelperPairing)
    .returning();

  return result;
}

export async function findWechatHelperPairingById(id: string) {
  const [result] = await db()
    .select()
    .from(wechatHelperPairing)
    .where(
      and(eq(wechatHelperPairing.id, id), isNull(wechatHelperPairing.deletedAt))
    );

  return result;
}

export async function findWechatHelperPairingByUserId(
  userId: string,
  id: string
) {
  const [result] = await db()
    .select()
    .from(wechatHelperPairing)
    .where(
      and(
        eq(wechatHelperPairing.id, id),
        eq(wechatHelperPairing.userId, userId),
        isNull(wechatHelperPairing.deletedAt)
      )
    );

  return result;
}

export async function getLatestWechatHelperPairingsByUserId(userId: string) {
  return db()
    .select()
    .from(wechatHelperPairing)
    .where(
      and(
        eq(wechatHelperPairing.userId, userId),
        isNull(wechatHelperPairing.deletedAt)
      )
    )
    .orderBy(desc(wechatHelperPairing.createdAt));
}

export async function updateWechatHelperPairingById(
  id: string,
  updateWechatHelperPairing: UpdateWechatHelperPairing
) {
  const [result] = await db()
    .update(wechatHelperPairing)
    .set(updateWechatHelperPairing)
    .where(eq(wechatHelperPairing.id, id))
    .returning();

  return result;
}
