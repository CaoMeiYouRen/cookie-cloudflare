import { Context, MiddlewareHandler } from 'hono'
import { env } from 'hono/adapter'
import { routePath } from 'hono/route'
import { Bindings } from '../types'

interface RateLimitEntry {
    count: number
    resetAt: number
}

/**
 * 进程内固定窗口限流。
 * 说明：Cloudflare Workers 每个 isolate 独立计数，无法跨 isolate 共享，
 * 生产环境仍建议在边缘（WAF / Rate Limiting Rules）再配置一层限流。
 */
const buckets = new Map<string, RateLimitEntry>()
const MAX_BUCKETS = 10000

function getClientIp(c: Context) {
    const cfConnectingIp = c.req.header('cf-connecting-ip')
    if (cfConnectingIp) {
        return cfConnectingIp
    }
    const forwardedFor = c.req.header('x-forwarded-for')
    if (forwardedFor) {
        return forwardedFor.split(',')[0].trim()
    }
    return c.req.header('x-real-ip') || 'unknown'
}

function prune(now: number) {
    if (buckets.size <= MAX_BUCKETS) {
        return
    }
    for (const [key, entry] of buckets) {
        if (entry.resetAt <= now) {
            buckets.delete(key)
        }
    }
    // 仍然超限时，按插入顺序淘汰最旧的记录，避免内存无限增长
    while (buckets.size > MAX_BUCKETS) {
        const oldest = buckets.keys().next().value
        if (oldest === undefined) {
            break
        }
        buckets.delete(oldest)
    }
}

export function rateLimit(defaultMax: number, defaultWindowMs: number): MiddlewareHandler<{ Bindings: Bindings }> {
    return async (c, next) => {
        const max = parseInt(env(c).RATE_LIMIT_MAX) || defaultMax
        const windowMs = parseInt(env(c).RATE_LIMIT_WINDOW) || defaultWindowMs
        const now = Date.now()
        const key = `${getClientIp(c)}:${routePath(c)}`
        let entry = buckets.get(key)
        if (!entry || entry.resetAt <= now) {
            entry = {
                count: 0,
                resetAt: now + windowMs,
            }
            buckets.set(key, entry)
        }
        entry.count += 1
        prune(now)
        if (entry.count > max) {
            c.header('Retry-After', String(Math.max(1, Math.ceil((entry.resetAt - now) / 1000))))
            return c.text('Too Many Requests', 429)
        }
        await next()
    }
}
