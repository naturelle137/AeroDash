import { fileURLToPath } from 'node:url'
import pg from 'pg'
import { createTokenVerifier } from './auth/token-verifier'
import { buildApp } from './app'
import { loadConfig } from './config'
import { migrate } from './migrate'
import { purgeShares } from './share/routes'

const config = loadConfig()
const pool = new pg.Pool({ connectionString: config.DATABASE_URL })
const migrationsDir = process.env['MIGRATIONS_DIR'] ?? fileURLToPath(new URL('../migrations', import.meta.url))

await migrate(pool, migrationsDir)
const verifier =
  config.OIDC_ISSUER && config.OIDC_AUDIENCE
    ? createTokenVerifier({
        issuer: config.OIDC_ISSUER,
        audience: config.OIDC_AUDIENCE,
        jwksUri: config.OIDC_JWKS_URI,
      })
    : undefined
const app = await buildApp({ pool, logLevel: config.LOG_LEVEL, verifier, corsOrigins: config.CORS_ORIGINS })

const purgeTimer = setInterval(() => {
  purgeShares(pool).catch((err: unknown) => app.log.error({ err }, 'share purge failed'))
}, 60 * 60 * 1000)
purgeTimer.unref()

const shutdown = async () => {
  clearInterval(purgeTimer)
  await app.close()
  await pool.end()
}
process.once('SIGTERM', () => void shutdown())
process.once('SIGINT', () => void shutdown())

await app.listen({ host: config.HOST, port: config.PORT })
