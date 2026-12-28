import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const rootDir = path.resolve(import.meta.dirname, '..')
const pkg = JSON.parse(readFileSync(path.join(rootDir, 'package.json'), 'utf-8'))

describe('packageManager 版本声明', () => {
    it('固定 pnpm 11 精确版本，确保 Workers Builds 与锁文件使用同一 pnpm 版本', () => {
        expect(pkg.packageManager).toMatch(/^pnpm@11\.\d+\.\d+$/)
    })
})
