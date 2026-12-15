import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import type { Pool } from 'pg'
import { InvalidTokenError, type AuthIdentity, type TokenVerifier } from './token-verifier'
import { ensureAccount } from './users'

declare module 'fastify' {
  interface FastifyRequest {
    identity?: AuthIdentity
  }
}

/** preHandler: any request without a valid bearer access token gets 401 and never reaches the route. */
export function requireAuth(verifier: TokenVerifier) {
  return async (req: FastifyRequest, reply: FastifyReply): Promise<void> => {
    const match = /^Bearer ([^\s]+)$/i.exec(req.headers.authorization ?? '')
    if (!match) {
      return reply.code(401).header('www-authenticate', 'Bearer').send({ error: 'unauthorized' })
    }
    try {
      req.identity = await verifier.verify(match[1]!)
    } catch (err) {
      if (err instanceof InvalidTokenError) {
        return reply
          .code(401)
          .header('www-authenticate', 'Bearer error="invalid_token"')
          .send({ error: 'unauthorized' })
      }
      req.log.error({ err }, 'token verification unavailable')
      return reply.code(503).send({ error: 'unavailable' })
    }
  }
}

export function registerAuthRoutes(app: FastifyInstance, pool: Pick<Pool, 'query'>, verifier: TokenVerifier): void {
  app.get('/me', { preHandler: requireAuth(verifier) }, async (req) => ensureAccount(pool, req.identity!))
}
