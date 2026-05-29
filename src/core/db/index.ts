import { closePostgresDb, getPostgresDb } from './postgres';

export function db(): any {
  return getPostgresDb() as any;
}

export function dbPostgres(): ReturnType<typeof getPostgresDb> {
  return getPostgresDb();
}

export async function closeDb() {
  await closePostgresDb();
}
