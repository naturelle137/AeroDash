import { fileURLToPath } from 'node:url'
import pg from 'pg'
import { buildApp } from './app'
import { loadConfig } from './config'
import { migrate } from './migrate'

const config = loadConfig()
const pool = new pg.Pool({ connectionString: config.DATABASE_URL })
const migrationsDir = process.env['MIGRATIONS_DIR'] ?? fileURLToPath(new URL('../migrations', import.meta.url))

await migrate(pool, migrationsDir)
const app = await buildApp({ pool, logLevel: config.LOG_LEVEL })

const shutdown = async () => {
  await app.close()
  await pool.end()
}
process.once('SIGTERM', () => void shutdown())
process.once('SIGINT', () => void shutdown())

await app.listen({ host: config.HOST, port: config.PORT })
