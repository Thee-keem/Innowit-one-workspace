/**
 * Diagnostic: which database does Prisma actually connect to when DATABASE_URL
 * is set explicitly on the command line?
 *
 * Prints the env var, then asks the server itself (SELECT current_database()).
 */
import { prisma } from '../server/prisma';

async function main(): Promise<void> {
  console.log('[probe] process.env.DATABASE_URL =', process.env.DATABASE_URL);
  const rows = await prisma.$queryRawUnsafe<Array<{ db: string; port: number }>>(
    'SELECT current_database() AS db, inet_server_port() AS port'
  );
  for (const r of rows) {
    console.log(`[probe] SERVER SAYS: database=${r.db} port=${r.port}`);
  }
}

main()
  .then(async () => {
    await prisma.$disconnect();
    process.exit(0);
  })
  .catch(async (err) => {
    console.error('[probe] FAILED:', err);
    process.exit(1);
  });
