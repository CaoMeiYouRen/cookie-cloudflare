import { Inflate } from 'pako'

export class DecompressedSizeExceededError extends Error {
    constructor(maxSize: number) {
        super(`Decompressed body exceeds ${maxSize} bytes`)
        this.name = 'DecompressedSizeExceededError'
    }
}

/**
 * 流式解压 gzip 数据，并在输出超过 maxSize 时立即中止。
 * 避免 `inflate(data, { to: 'string' })` 一次性分配导致的解压炸弹。
 */
export function inflateToString(input: ArrayBuffer | Uint8Array, maxSize: number): string {
    if (!Number.isFinite(maxSize) || maxSize <= 0) {
        throw new DecompressedSizeExceededError(maxSize)
    }
    const data = input instanceof Uint8Array ? input : new Uint8Array(input)
    const inflator = new Inflate({ chunkSize: 64 * 1024 })
    const chunks: Uint8Array[] = []
    let total = 0
    inflator.onData = (chunk) => {
        total += chunk.length
        if (total > maxSize) {
            throw new DecompressedSizeExceededError(maxSize)
        }
        chunks.push(chunk)
    }
    const ok = inflator.push(data, true)
    if (!ok || inflator.err) {
        throw new Error(`Invalid gzip body: ${inflator.msg || inflator.err}`)
    }
    const output = new Uint8Array(total)
    let offset = 0
    for (const chunk of chunks) {
        output.set(chunk, offset)
        offset += chunk.length
    }
    return new TextDecoder().decode(output)
}
