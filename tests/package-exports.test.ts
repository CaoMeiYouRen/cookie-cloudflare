import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const rootDir = path.resolve(import.meta.dirname, '..')
const pkg = JSON.parse(readFileSync(path.join(rootDir, 'package.json'), 'utf-8'))

describe('package exports 与 ESM-only 产物一致', () => {
    it('保持 ESM-only 入口声明', () => {
        expect(pkg.type).toBe('module')
        expect(pkg.main).toBe('dist/index.mjs')
        expect(pkg.module).toBe('dist/index.mjs')
        expect(pkg.types).toBeUndefined()
    })

    it('exports 仅声明指向 .mjs 的 import 条件', () => {
        expect(pkg.exports).toEqual({
            '.': {
                import: './dist/index.mjs',
            },
        })
        expect(pkg.exports['.']).not.toHaveProperty('require')
        expect(pkg.exports['.']).not.toHaveProperty('types')
    })
})
