import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus } from '@nestjs/common';
import type { Request, Response } from 'express';

interface Problem {
  type: string;
  title: string;
  status: number;
  detail?: string;
  instance?: string;
}

function detailOf(exception: HttpException): string | undefined {
  const body: string | object = exception.getResponse();
  if (typeof body === 'string') return body;
  const message = (body as { message?: unknown }).message;
  if (Array.isArray(message)) return message.map(String).join('; ');
  if (typeof message === 'string') return message;
  return undefined;
}

/**
 * Rend toute exception au format RFC 9457 (application/problem+json).
 * Aucune fuite de pile ; le message HTTP devient `detail`.
 */
@Catch()
export class ProblemFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();
    const req = ctx.getRequest<Request>();

    const status = exception instanceof HttpException
      ? exception.getStatus()
      : HttpStatus.INTERNAL_SERVER_ERROR;

    const problem: Problem = {
      type: 'about:blank',
      title: HttpStatus[status] ?? 'Error',
      status,
      detail: exception instanceof HttpException ? detailOf(exception) : undefined,
      instance: req.originalUrl,
    };

    res.status(status).type('application/problem+json').json(problem);
  }
}
