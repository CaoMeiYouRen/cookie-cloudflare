import path from 'path'

/**
 * CookieCloud 的 uuid 仅允许字母、数字、下划线和短横线。
 * 该白名单同时阻断了 `../`、`/`、`\`、`.`、NUL 等路径穿越字符。
 */
const UUID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/

export function isValidUuid(uuid: unknown): uuid is string {
    return typeof uuid === 'string' && UUID_PATTERN.test(uuid)
}

/**
 * 在 dataDir 下解析 uuid 对应的数据文件路径。
 * 即使调用方漏掉 isValidUuid，也会因前缀校验失败而拒绝越界路径。
 */
export function resolveDataFilePath(dataDir: string, uuid: string): string {
    const baseDir = path.resolve(dataDir)
    const filePath = path.resolve(baseDir, `${uuid}.json`)
    if (!filePath.startsWith(`${baseDir}${path.sep}`)) {
        throw new Error('Invalid uuid')
    }
    return filePath
}
