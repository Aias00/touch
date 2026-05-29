import { defineConfig } from 'drizzle-kit';

import { envConfigs } from '@/config';

export default defineConfig({
  out: envConfigs.db_migrations_out,
  schema: './src/config/db/schema.postgres.ts',
  dialect: 'postgresql',
  dbCredentials: {
    url: envConfigs.database_url ?? '',
  },
  migrations: {
    schema: envConfigs.db_migrations_schema,
    table: envConfigs.db_migrations_table,
  },
});
