import { gzipSync } from 'zlib'
import path from 'path'
import fs from 'fs-extra'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import app from '../src/app'
import { inflateToString } from '../src/utils/inflate'
import { resolveDataFilePath } from '../src/utils/uuid'

const dataDir = path.resolve(process.cwd(), 'data')
const createdFiles = new Set<string>()

function gzipBody(value: unknown) {
    return gzipSync(JSON.stringify(value))
}

async function postUpdate(body: Uint8Array, headers: Record<string, string> = {}) {
    return app.request('/update', {
        method: 'POST',
        headers: {
            'Content-Encoding': 'gzip',
            ...headers,
        },
        body: new Uint8Array(body),
    })
}

describe('uuid 路径穿越防护', () => {
    it('拒绝带 ../ 的 uuid 写入', async () => {
        const filePath = path.resolve(dataDir, '../poc.json')
        createdFiles.add(filePath)
        const response = await postUpdate(gzipBody({ encrypted: 'test', uuid: '../poc', type: 'crypto' }))
        expect(response.status).toBe(400)
        expect(fs.existsSync(filePath)).toBe(false)
    })

    it('拒绝 URL 编码后的路径穿越读取', async () => {
        const response = await app.request('/get/..%2F..%2Fetc%2Fpasswd')
        expect(response.status).toBe(400)
    })

    it('resolveDataFilePath 对越界路径抛出异常', () => {
        expect(() => resolveDataFilePath(dataDir, '../poc')).toThrow('Invalid uuid')
        expect(() => resolveDataFilePath(dataDir, '../../etc/passwd')).toThrow('Invalid uuid')
    })
})

describe('正常读写', () => {
    const uuid = 'vitest-uuid'
    const filePath = path.resolve(dataDir, `${uuid}.json`)

    beforeEach(() => {
        createdFiles.add(filePath)
    })

    it('合法 uuid 可以写入并读取', async () => {
        const encrypted = 'encrypted-value'
        const updateResponse = await postUpdate(gzipBody({ encrypted, uuid, type: 'crypto' }))
        expect(updateResponse.status).toBe(200)
        expect(await updateResponse.json()).toEqual({ action: 'done' })

        const getResponse = await app.request(`/get/${uuid}`)
        expect(getResponse.status).toBe(200)
        expect(await getResponse.json()).toEqual({ encrypted, type: 'crypto' })
    })
})

describe('解压与限流防护', () => {
    const originalMaxDecompressedSize = process.env.MAX_DECOMPRESSED_SIZE
    const originalRateLimitMax = process.env.RATE_LIMIT_MAX
    const originalRateLimitWindow = process.env.RATE_LIMIT_WINDOW

    afterAll(() => {
        process.env.MAX_DECOMPRESSED_SIZE = originalMaxDecompressedSize
        process.env.RATE_LIMIT_MAX = originalRateLimitMax
        process.env.RATE_LIMIT_WINDOW = originalRateLimitWindow
    })

    it('解压结果超过上限时中止', () => {
        const bomb = gzipSync(Buffer.alloc(1024 * 1024, 65))
        expect(() => inflateToString(bomb, 1024)).toThrow('Decompressed body exceeds')
    })

    it('超过解压上限的 /update 返回 400', async () => {
        process.env.MAX_DECOMPRESSED_SIZE = '1024'
        const bomb = gzipSync(JSON.stringify({ encrypted: 'a'.repeat(4096), uuid: 'vitest-bomb', type: 'crypto' }))
        const response = await postUpdate(bomb)
        expect(response.status).toBe(400)
    })

    it('同一来源超过限流阈值返回 429', async () => {
        process.env.RATE_LIMIT_MAX = '2'
        process.env.RATE_LIMIT_WINDOW = '60000'
        const headers = { 'x-forwarded-for': '203.0.113.10' }
        const body = gzipBody({ encrypted: 'x', uuid: 'vitest-rate', type: 'crypto' })
        createdFiles.add(path.resolve(dataDir, 'vitest-rate.json'))

        expect((await postUpdate(body, headers)).status).toBe(200)
        expect((await postUpdate(body, headers)).status).toBe(200)
        expect((await postUpdate(body, headers)).status).toBe(429)
    })
})

describe('CORS 策略', () => {
    it('不放行任意网站来源', async () => {
        const response = await app.request('/get/cors-probe', {
            headers: { Origin: 'https://evil.example' },
        })
        expect(response.headers.get('access-control-allow-origin')).toBeNull()
    })

    it('放行浏览器扩展来源', async () => {
        const origin = 'chrome-extension://abcdefghijklmnop'
        const response = await app.request('/get/cors-probe', {
            headers: { Origin: origin },
        })
        expect(response.headers.get('access-control-allow-origin')).toBe(origin)
    })
})

afterAll(async () => {
    for (const filePath of createdFiles) {
        await fs.remove(filePath).catch(() => undefined)
    }
})
