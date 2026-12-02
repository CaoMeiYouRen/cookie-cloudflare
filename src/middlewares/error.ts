import { Context } from 'hono'
import { HTTPException } from 'hono/http-exception'
import { ErrorHandler, HTTPResponseError, NotFoundHandler } from 'hono/types'
import { StatusCode } from 'hono/utils/http-status'
import logger from '@/middlewares/logger'

export const errorhandler: ErrorHandler = (error: HTTPResponseError, c: Context) => {
    const isProduction = process.env.NODE_ENV === 'production'
    let message = error.stack
    if (isProduction) {
        // 生产环境只对 HTTPException 返回其安全的 message，其余统一收敛，避免泄露路径与内部实现
        message = error instanceof HTTPException ? error.message : 'Internal Server Error'
    }
    let status = 500
    if (error instanceof HTTPException) {
        const response = error.getResponse()
        status = response.status
    }
    const method = c.req.method
    const requestPath = c.req.path
    logger.error(`Error in ${method} ${requestPath}: \n${message}`)
    return c.json({
        status,
        message,
    }, status as StatusCode)
}

export const notFoundHandler: NotFoundHandler = (c: Context) => {
    const method = c.req.method
    const requestPath = c.req.path
    const message = `Cannot ${method} ${requestPath}`
    logger.warn(message)
    return c.json({
        status: 404,
        message,
    }, 404)
}
