/** Zentraler REST-Client. Alle Fehler werden als ApiError mit deutscher Meldung geworfen. */

export class ApiError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

type QueryValue = string | number | boolean | null | undefined;

function buildUrl(path: string, query?: Record<string, QueryValue>): string {
  const base = path.startsWith('/api') ? path : `/api${path.startsWith('/') ? path : `/${path}`}`;
  if (!query) return base;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && value !== '') params.set(key, String(value));
  }
  const qs = params.toString();
  return qs ? `${base}?${qs}` : base;
}

async function parseError(response: Response): Promise<ApiError> {
  let message = `Anfrage fehlgeschlagen (${response.status}).`;
  let code: string | undefined;
  try {
    const data = (await response.json()) as { error?: string; message?: string; code?: string };
    if (data?.error) message = data.error;
    else if (data?.message) message = data.message;
    code = data?.code;
  } catch {
    // Antwort war kein JSON
  }
  if (response.status === 404 && message.startsWith('Anfrage fehlgeschlagen')) {
    message = 'Der angeforderte Eintrag wurde nicht gefunden.';
  }
  if (response.status >= 500 && !code) {
    message = 'Der lokale Server hat einen Fehler gemeldet. Bitte versuche es erneut.';
  }
  return new ApiError(message, response.status, code);
}

async function request<T>(method: string, path: string, body?: unknown, query?: Record<string, QueryValue>): Promise<T> {
  const url = buildUrl(path, query);
  const init: RequestInit = { method, headers: { Accept: 'application/json' } };
  if (body !== undefined) {
    if (body instanceof FormData) {
      init.body = body;
    } else {
      init.headers = { ...(init.headers as Record<string, string>), 'Content-Type': 'application/json' };
      init.body = JSON.stringify(body);
    }
  }
  let response: Response;
  try {
    response = await fetch(url, init);
  } catch {
    throw new ApiError('Der lokale FocusFlow-Server ist nicht erreichbar. Läuft er noch?', 0, 'NETWORK_ERROR');
  }
  if (!response.ok) throw await parseError(response);
  if (response.status === 204) return undefined as T;
  const contentType = response.headers.get('content-type') ?? '';
  if (!contentType.includes('application/json')) {
    return (await response.text()) as unknown as T;
  }
  return (await response.json()) as T;
}

export const api = {
  get<T>(path: string, query?: Record<string, QueryValue>): Promise<T> {
    return request<T>('GET', path, undefined, query);
  },
  post<T>(path: string, body: unknown = {}): Promise<T> {
    return request<T>('POST', path, body);
  },
  put<T>(path: string, body: unknown = {}): Promise<T> {
    return request<T>('PUT', path, body);
  },
  patch<T>(path: string, body: unknown = {}): Promise<T> {
    return request<T>('PATCH', path, body);
  },
  delete<T>(path: string): Promise<T> {
    return request<T>('DELETE', path);
  },
  upload<T>(path: string, file: File, fields?: Record<string, string>): Promise<T> {
    const form = new FormData();
    form.append('file', file);
    if (fields) for (const [k, v] of Object.entries(fields)) form.append(k, v);
    return request<T>('POST', path, form);
  },
  rawUrl(path: string): string {
    return buildUrl(path);
  },
};

/** Lädt eine Datei über die API und stößt den Browser-Download an. */
export async function downloadFromApi(path: string, fallbackFilename: string): Promise<void> {
  let response: Response;
  try {
    response = await fetch(buildUrl(path));
  } catch {
    throw new ApiError('Der lokale Server ist nicht erreichbar.', 0, 'NETWORK_ERROR');
  }
  if (!response.ok) throw await parseError(response);
  const blob = await response.blob();
  const disposition = response.headers.get('content-disposition') ?? '';
  const match = /filename\*?=(?:UTF-8''|")?([^";]+)/i.exec(disposition);
  const filename = match ? decodeURIComponent(match[1].replace(/"/g, '')) : fallbackFilename;
  triggerDownload(blob, filename);
}

export function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function extractErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return 'Ein unerwarteter Fehler ist aufgetreten.';
}
