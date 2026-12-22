import { describe, expect, it } from 'vitest'
import app from '../src/app'

describe('Hono 5 运行时兼容', () => {
    it('根路由返回问候', async () => {
        const response = await app.request('/')
        expect(response.status).toBe(200)
        expect(await response.json()).toEqual({ message: 'Hello Hono!' })
    })

    it('/runtime 返回当前运行时', async () => {
        const response = await app.request('/runtime')
        expect(response.status).toBe(200)
        expect(await response.json()).toEqual({ runtime: 'node' })
    })

    it('未知路由返回 JSON 404', async () => {
        const response = await app.request('/not-exist')
        expect(response.status).toBe(404)
        expect(await response.json()).toMatchObject({ status: 404 })
    })

    it('Vercel 入口导出请求监听器', async () => {
        const vercel = await import('../src/vercel')
        expect(vercel.runtime).toBe('nodejs')
        expect(typeof vercel.default).toBe('function')
    })
})
