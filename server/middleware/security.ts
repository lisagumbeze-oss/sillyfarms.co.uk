import type { NextFunction, Request, Response } from 'express';

export function securityHeadersMiddleware(
  _req: Request,
  res: Response,
  next: NextFunction
): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-DNS-Prefetch-Control', 'off');
  res.setHeader(
    'Permissions-Policy',
    'camera=(), microphone=(), geolocation=(), payment=()'
  );
  next();
}

export function apiErrorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  const errObj =
    typeof err === 'object' && err !== null
      ? (err as { status?: unknown; message?: unknown; code?: unknown })
      : null;

  const status =
    errObj && typeof errObj.status === 'number' ? errObj.status : 500;

  const safeStatus = status >= 400 && status < 600 ? status : 500;

  if (safeStatus === 500) {
    res.status(500).json({
      error: 'An unexpected server error occurred.',
    });
    return;
  }

  const safeMessage =
    errObj && typeof errObj.message === 'string' && errObj.message.length > 0
      ? errObj.message
      : 'Request could not be processed.';

  res.status(safeStatus).json({
    error: safeMessage,
    ...(errObj && typeof errObj.code === 'string' ? { code: errObj.code } : {}),
  });
}

export function sanitizePlainText(value: unknown, maxLength: number): string {
  if (typeof value !== 'string') return '';
  return value.replace(/[\u0000-\u001F\u007F]/g, ' ').trim().slice(0, maxLength);
}
