export class HttpError extends Error {
  status: number;
  code?: string;

  constructor(status: number, message: string, code?: string) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.code = code;
  }
}

export const badRequest = (message: string): HttpError => new HttpError(400, message, 'BAD_REQUEST');
export const unauthorized = (message = 'Nicht autorisiert.'): HttpError => new HttpError(401, message, 'UNAUTHORIZED');
export const notFound = (message = 'Eintrag nicht gefunden.'): HttpError => new HttpError(404, message, 'NOT_FOUND');
export const conflict = (message: string): HttpError => new HttpError(409, message, 'CONFLICT');
