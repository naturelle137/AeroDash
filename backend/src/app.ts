import Fastify, { type FastifyInstance } from 'fastify'
import type { Pool } from 'pg'
import pkg from '../package.json' with { type: 'json' }

export interface AppDeps {
  pool: Pick<Pool, 'query'>
  logLevel?: string
}

export function buildApp({ pool, logLevel = 'info' }: AppDeps): FastifyInstance {
  const app = Fastify({ logger: { level: logLevel } })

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

  return app
}
