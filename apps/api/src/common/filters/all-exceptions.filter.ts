import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import type { Request, Response } from 'express';
import { currentRequest } from '../observability/request-context';

/** Bilingual message for rate-limited requests, matching the Arabic + English UI. */
export const TOO_MANY_REQUESTS_MESSAGE = {
  ar: 'عدد الطلبات كبير جدًا. يرجى الانتظار قليلًا ثم المحاولة مرة أخرى.',
  en: 'Too many requests. Please wait a moment and try again.',
};

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('Exceptions');

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const res = http.getResponse<Response>();
    const req = http.getRequest<Request & { requestId?: string }>();
    const isHttp = exception instanceof HttpException;
    const status = isHttp ? exception.getStatus() : HttpStatus.INTERNAL_SERVER_ERROR;
    const requestId = currentRequest()?.requestId ?? req.requestId;

    this.logger.error(JSON.stringify({
      event: 'http_error',
      requestId,
      method: req.method,
      path: req.originalUrl ?? req.url,
      status,
      message: exception instanceof Error ? exception.message : String(exception),
      stack: !isHttp && exception instanceof Error ? exception.stack : undefined,
    }));

    const body =
      status === HttpStatus.TOO_MANY_REQUESTS
        ? { message: TOO_MANY_REQUESTS_MESSAGE }
        : isHttp
          ? exception.getResponse()
          : 'Internal server error';
    res.status(status).json({
      statusCode: status,
      error: typeof body === 'string' ? { message: body } : body,
      requestId,
      timestamp: new Date().toISOString(),
    });
  }
}
