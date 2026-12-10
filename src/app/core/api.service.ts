import { HttpClient, HttpHeaders, HttpInterceptorFn, HttpParams, HttpResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { CONFIG } from './config';
import {
  ApiResult,
  Archived,
  CmsDocument,
  DocumentCreate,
  DocumentCreated,
  DocumentPage,
  DocumentQuery,
  DocumentUpdate,
  DocumentUpdated,
  Health,
  Metrics,
  Published,
  ReviewSubmitted,
  Template,
  TemplateCreate,
  TemplateCreated,
  TemplateDeleted,
  TemplatePage,
  TemplateUpdate,
  TemplateUpdated,
  ContentType,
} from './models';

const REPLAY_HEADER = 'Idempotent-Replayed';

/** Clave para la cabecera Idempotency-Key: una por operación del usuario, reutilizable al reintentar. */
export function newIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID();
  }
  const bytes = Array.from({ length: 16 }, () => Math.floor(Math.random() * 256));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = bytes.map((b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** Antepone el origen de la API y agrega X-API-Key cuando está configurada. */
export const apiInterceptor: HttpInterceptorFn = (req, next) => {
  const isApi = req.url.startsWith('/api/') || req.url === '/health';
  if (!isApi) {
    return next(req);
  }
  let headers = req.headers;
  if (CONFIG.apiKey) {
    headers = headers.set('X-API-Key', CONFIG.apiKey);
  }
  return next(req.clone({ url: CONFIG.apiBaseUrl + req.url, headers }));
};

function params(values: object): HttpParams {
  let result = new HttpParams();
  for (const [key, value] of Object.entries(values)) {
    if (value !== null && value !== undefined && value !== '') {
      result = result.set(key, String(value));
    }
  }
  return result;
}

@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);
  private readonly base = '/api/v1';

  // -- utilidades -----------------------------------------------------------------------------

  private async send<T>(
    method: string,
    url: string,
    options: { body?: unknown; params?: HttpParams; idempotencyKey?: string } = {},
  ): Promise<ApiResult<T>> {
    let headers = new HttpHeaders();
    if (options.idempotencyKey) {
      headers = headers.set('Idempotency-Key', options.idempotencyKey);
    }
    const response: HttpResponse<T> = await firstValueFrom(
      this.http.request<T>(method, url, {
        body: options.body,
        params: options.params,
        headers,
        observe: 'response',
      }),
    );
    return {
      status: response.status,
      body: response.body as T,
      replayed: response.headers.get(REPLAY_HEADER) === 'true',
      idempotencyKey: options.idempotencyKey,
    };
  }

  private async get<T>(url: string, query: object = {}): Promise<T> {
    return (await this.send<T>('GET', url, { params: params(query) })).body;
  }

  health(): Promise<Health> {
    return firstValueFrom(this.http.get<Health>('/health'));
  }

  // -- plantillas (endpoints 1 a 4) -----------------------------------------------------------

  listTemplates(query: { target_type?: ContentType | null; cursor?: string | null; limit?: number } = {}) {
    return this.get<TemplatePage>(`${this.base}/templates`, query);
  }

  /** Recorre todas las páginas del cursor: la consola necesita el catálogo completo de plantillas. */
  async allTemplates(): Promise<Template[]> {
    const items: Template[] = [];
    let cursor: string | null = null;
    do {
      const page: TemplatePage = await this.listTemplates({ cursor, limit: 100 });
      items.push(...page.items);
      cursor = page.next_cursor;
    } while (cursor);
    return items;
  }

  createTemplate(body: TemplateCreate, idempotencyKey = newIdempotencyKey()) {
    return this.send<TemplateCreated>('POST', `${this.base}/templates`, { body, idempotencyKey });
  }

  updateTemplate(templateId: string, body: TemplateUpdate) {
    return this.send<TemplateUpdated>('PUT', `${this.base}/templates/${templateId}`, { body });
  }

  deleteTemplate(templateId: string, fallbackTemplateId?: string | null) {
    return this.send<TemplateDeleted>('DELETE', `${this.base}/templates/${templateId}`, {
      params: params({ fallback_template_id: fallbackTemplateId }),
    });
  }

  // -- documentos (endpoints 5 a 7 y 9 a 15) --------------------------------------------------

  listDocuments(query: DocumentQuery = {}) {
    return this.get<DocumentPage>(`${this.base}/documents`, query);
  }

  getDocument(documentId: string) {
    return this.get<CmsDocument>(`${this.base}/documents/${documentId}`);
  }

  createDocument(body: DocumentCreate, idempotencyKey = newIdempotencyKey()) {
    return this.send<DocumentCreated>('POST', `${this.base}/documents`, { body, idempotencyKey });
  }

  updateDocument(documentId: string, body: DocumentUpdate) {
    return this.send<DocumentUpdated>('PUT', `${this.base}/documents/${documentId}`, { body });
  }

  submitReview(documentId: string, idempotencyKey = newIdempotencyKey()) {
    return this.send<ReviewSubmitted>('POST', `${this.base}/documents/${documentId}/submit-review`, {
      idempotencyKey,
    });
  }

  publish(documentId: string, overrideReviewWarnings: boolean, idempotencyKey = newIdempotencyKey()) {
    return this.send<Published>('POST', `${this.base}/documents/${documentId}/publish`, {
      body: { override_review_warnings: overrideReviewWarnings },
      idempotencyKey,
    });
  }

  archive(documentId: string, idempotencyKey = newIdempotencyKey()) {
    return this.send<Archived>('POST', `${this.base}/documents/${documentId}/archive`, { idempotencyKey });
  }

  deleteDocument(documentId: string) {
    return this.send<null>('DELETE', `${this.base}/documents/${documentId}`);
  }

  metrics(documentId: string, dateFrom?: string | null, dateTo?: string | null) {
    return this.get<Metrics>(`${this.base}/documents/${documentId}/metrics`, {
      date_from: dateFrom,
      date_to: dateTo,
    });
  }

  /** Dirección del WebSocket de la vista previa (endpoint 8). */
  livePreviewUrl(documentId: string): string {
    const origin = CONFIG.apiBaseUrl || window.location.origin;
    const url = new URL(`${this.base}/documents/${documentId}/live-preview`, origin);
    url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
    if (CONFIG.apiKey) {
      url.searchParams.set('api_key', CONFIG.apiKey);
    }
    return url.toString();
  }
}
