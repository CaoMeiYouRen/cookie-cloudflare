import { Hono } from 'hono'
import { timeout } from 'hono/timeout'
import { cors } from 'hono/cors'
import { secureHeaders } from 'hono/secure-headers'
import { showRoutes } from 'hono/dev'
import { env, getRuntimeKey } from 'hono/adapter'
import { bodyLimit } from 'hono/body-limit'
import { __DEV__ } from './env'
import { loggerMiddleware } from './middlewares/logger'
import { errorhandler, notFoundHandler } from './middlewares/error'
import { Bindings } from './types'
import routes from './routes'

const app = new Hono<{ Bindings: Bindings }>()

app.use(loggerMiddleware)
app.use((c, next) => {
    const TIMEOUT = parseInt(env(c).TIMEOUT) || 60000
    return timeout(TIMEOUT)(c, next)
})
app.use(cors({
    origin: (origin, c) => {
        if (!origin) {
            return undefined
        }
        // 浏览器扩展（CookieCloud 客户端）来源
        if (origin.startsWith('chrome-extension://') || origin.startsWith('moz-extension://')) {
            return origin
        }
        const allowList = (env(c).CORS_ORIGIN || '').split(',').map((item) => item.trim()).filter(Boolean)
        if (allowList.includes('*')) {
            return origin
        }
        return allowList.includes(origin) ? origin : undefined
    },
}))
app.use(secureHeaders())
app.use((c, next) => {
    const MAX_BODY_SIZE = parseInt(env(c).MAX_BODY_SIZE) || 10 * 1024 * 1024
    return bodyLimit({
        maxSize: MAX_BODY_SIZE,
    })(c, next)
})

app.onError(errorhandler)
app.notFound(notFoundHandler)

app.all('/', (c) => c.json({
    message: 'Hello Hono!',
}))

app.all('/runtime', (c) => c.json({
    runtime: getRuntimeKey(),
}))

app.route('/', routes)

if (__DEV__) {
    showRoutes(app, {
        verbose: true,
    })
}

export default app
