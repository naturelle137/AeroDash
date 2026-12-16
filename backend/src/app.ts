import cors from '@fastify/cors'
import rateLimit from '@fastify/rate-limit'
import Fastify, { type FastifyInstance } from 'fastify'
import type { Pool } from 'pg'
import { registerAuthRoutes } from './auth/routes'
import { registerOrgRoutes } from './orgs/routes'
import { registerSyncRoutes } from './sync/routes'
import { registerShareRoutes } from './share/routes'
import type { TokenVerifier } from './auth/token-verifier'
import pkg from '../package.json' with { type: 'json' }

export interface AppDeps {
  pool: Pick<Pool, 'query'>
  logLevel?: string
  /** Absent: sign-in is not configured and no authenticated route exists. */
  verifier?: TokenVerifier | undefined
  corsOrigins?: string[]
  /** Requests per minute and client; lifted by tests that issue hundreds of calls. */
  rateLimitMax?: number
  /** Share-code lookups per minute and client address. */
  redeemRateLimitMax?: number
}

export async function buildApp({ pool, logLevel = 'info', verifier, corsOrigins = [], rateLimitMax = 100, redeemRateLimitMax = 10 }: AppDeps): Promise<FastifyInstance> {
  const app = Fastify({ logger: { level: logLevel } })

  await app.register(rateLimit, { max: rateLimitMax, timeWindow: '1 minute' })

  if (corsOrigins.length > 0) {
    await app.register(cors, { origin: corsOrigins, allowedHeaders: ['authorization', 'content-type'], methods: ['GET', 'HEAD', 'POST', 'DELETE'] })
  }

  app.get('/health', async (_req, reply) => {
    try {
      await pool.query('SELECT 1')
      return { status: 'ok' }
    } catch (err) {
      app.log.error({ err }, 'database health check failed')
      return reply.code(503).send({ status: 'unavailable' })
    }
  })

  app.get('/version', async () => ({ name: pkg.name, version: pkg.version }))

  if (verifier) {
    registerAuthRoutes(app, pool, verifier)
    registerOrgRoutes(app, pool, verifier)
    registerSyncRoutes(app, pool, verifier)
    registerShareRoutes(app, pool, verifier, { redeemRateLimitMax })
  }

  return app
}
