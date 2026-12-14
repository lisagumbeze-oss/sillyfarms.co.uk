export interface AdminStatusResponse {
  readonly databaseConfigured: boolean;
  readonly databaseConnected: boolean;
  readonly previewMode: boolean;
  readonly bootstrapRequired: boolean;
  readonly bootstrapSecretConfigured: boolean;
}

export interface AdminUserProfile {
  readonly id: string;
  readonly fullName: string;
  readonly email: string;
  readonly role:
    | 'SUPER_ADMIN'
    | 'ADMIN'
    | 'COMPLIANCE_REVIEWER'
    | 'CATALOGUE_MANAGER'
    | 'SUPPORT';
  readonly permissions: readonly string[];
}

export class AdminApiError extends Error {
  public readonly status: number;
  public readonly code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export async function adminFetch<T>(
  path: string,
  options: RequestInit & { csrfToken?: string | null } = {}
): Promise<T> {
  const { csrfToken, headers, ...rest } = options;
  const method = (rest.method ?? 'GET').toUpperCase();

  const mergedHeaders = new Headers(headers);
  if (!mergedHeaders.has('Content-Type') && rest.body) {
    mergedHeaders.set('Content-Type', 'application/json');
  }
  if (
    csrfToken &&
    method !== 'GET' &&
    method !== 'HEAD' &&
    method !== 'OPTIONS'
  ) {
    mergedHeaders.set('X-CSRF-Token', csrfToken);
  }

  const response = await fetch(path, {
    ...rest,
    credentials: 'include',
    headers: mergedHeaders,
  });

  const text = await response.text();
  const data = text ? (JSON.parse(text) as Record<string, unknown>) : {};

  if (!response.ok) {
    const message =
      typeof data.error === 'string'
        ? data.error
        : `Request failed with status ${response.status}`;
    const code = typeof data.code === 'string' ? data.code : undefined;
    throw new AdminApiError(message, response.status, code);
  }

  return data as T;
}
