/** Tipos del contrato de cms-core-api v1 (ver docs/openapi.json en la carpeta de la API). */

export type ContentType = 'DEV_BLOG' | 'LANDING_PAGE' | 'LANDING_CV';
export type DocumentStatus = 'BORRADOR' | 'EN_REVISION' | 'PUBLICADO' | 'ARCHIVADO';
export type BlockType = 'HEADING' | 'PARAGRAPH' | 'CODE' | 'QUOTE' | 'LIST' | 'IMAGE' | 'SECTION';
export type MetadataType = 'STRING' | 'INT' | 'FLOAT' | 'BOOL' | 'DATE' | 'URL' | 'LIST';
export type LifecycleStage = 'LANZAMIENTO' | 'CRECIMIENTO' | 'MADUREZ' | 'DECLIVE';

export const CONTENT_TYPES: ContentType[] = ['DEV_BLOG', 'LANDING_PAGE', 'LANDING_CV'];
export const STATUSES: DocumentStatus[] = ['BORRADOR', 'EN_REVISION', 'PUBLICADO', 'ARCHIVADO'];
export const BLOCK_TYPES: BlockType[] = ['HEADING', 'PARAGRAPH', 'CODE', 'QUOTE', 'LIST', 'IMAGE', 'SECTION'];
export const METADATA_TYPES: MetadataType[] = ['STRING', 'INT', 'FLOAT', 'BOOL', 'DATE', 'URL', 'LIST'];
export const LIFECYCLE: LifecycleStage[] = ['LANZAMIENTO', 'CRECIMIENTO', 'MADUREZ', 'DECLIVE'];

export interface MetadataRule {
  field_key: string;
  expected_type: MetadataType;
  is_required: boolean;
}

export interface Template {
  template_id: string;
  name: string;
  target_type: ContentType;
  is_default: boolean;
  allow_published_edit: boolean;
  metadata_contract: MetadataRule[];
  layout_structure: Record<string, unknown>;
}

export interface TemplatePage {
  items: Template[];
  next_cursor: string | null;
}

export interface TemplateCreate {
  name: string;
  target_type: ContentType;
  is_default: boolean;
  allow_published_edit: boolean;
  metadata_contract: MetadataRule[];
  layout_structure: Record<string, unknown>;
}

export interface TemplateUpdate {
  name: string;
  is_default: boolean;
  metadata_contract: MetadataRule[];
  layout_structure: Record<string, unknown>;
}

/** Respuesta de POST /templates (201): sin el contrato. */
export interface TemplateCreated {
  template_id: string;
  name: string;
  target_type: ContentType;
  is_default: boolean;
  allow_published_edit: boolean;
  created_at: string;
}

/** Respuesta de PUT /templates/{id}. */
export interface TemplateUpdated {
  template_id: string;
  name: string;
  is_default: boolean;
  metadata_contract: MetadataRule[];
  layout_structure: Record<string, unknown>;
}

export interface TemplateDeleted {
  deleted_template_id: string;
  reassigned_drafts_count: number;
  active_fallback_template_id: string;
}

export type BlockPayload = Record<string, unknown>;

export interface CanvasBlock {
  block_id: string;
  block_type: BlockType;
  order_index: number;
  content_payload: BlockPayload;
  style_config: Record<string, unknown> | null;
}

export interface CanvasBlockIn {
  block_id?: string;
  block_type: BlockType;
  order_index: number;
  content_payload: BlockPayload;
  style_config?: Record<string, unknown> | null;
}

export interface Finding {
  issue: string;
  line: number | null;
  block_id: string | null;
  category: string | null;
}

export interface Review {
  report_id: string;
  findings: Finding[];
  audited_at: string;
}

export interface FrozenTemplate {
  source_template_id: string;
  layout_structure: Record<string, unknown>;
  metadata_contract: MetadataRule[];
  allow_published_edit: boolean;
}

export type MetadataValues = Record<string, unknown>;

export interface CmsDocument {
  document_id: string;
  title: string;
  slug: string;
  content_type: ContentType;
  status: DocumentStatus;
  template_id: string;
  frozen_template: FrozenTemplate | null;
  metadata_values: MetadataValues;
  canvas_blocks: CanvasBlock[];
  latest_review: Review | null;
  updated_at: string;
  published_at: string | null;
}

export interface DocumentSummary {
  document_id: string;
  title: string;
  slug: string;
  content_type: ContentType;
  status: DocumentStatus;
  template_id: string;
  findings_count: number | null;
  updated_at: string;
  published_at: string | null;
}

export interface DocumentPage {
  items: DocumentSummary[];
  next_cursor: string | null;
  status_counts: Record<DocumentStatus, number>;
}

export interface DocumentQuery {
  status?: DocumentStatus | null;
  content_type?: ContentType | null;
  template_id?: string | null;
  q?: string | null;
  cursor?: string | null;
  limit?: number;
}

export interface DocumentCreate {
  title: string;
  slug: string;
  content_type: ContentType;
  template_id: string;
  metadata_values?: MetadataValues;
  canvas_blocks: CanvasBlockIn[];
}

export interface DocumentCreated {
  document_id: string;
  status: DocumentStatus;
  slug: string;
  template_id: string;
  updated_at: string;
}

export interface DocumentUpdate {
  title: string;
  slug: string;
  template_id?: string;
  metadata_values: MetadataValues;
  canvas_blocks: CanvasBlockIn[];
}

export interface DocumentUpdated {
  document_id: string;
  status: DocumentStatus;
  updated_at: string;
  recompilation_triggered: boolean;
}

export interface ReviewSubmitted {
  document_id: string;
  status: DocumentStatus;
  latest_review: Review | null;
}

export interface Published {
  document_id: string;
  status: DocumentStatus;
  frozen_template: FrozenTemplate;
  published_at: string;
}

export interface Archived {
  document_id: string;
  status: DocumentStatus;
  updated_at: string;
}

export interface Metrics {
  document_id: string;
  metric_reference_id: string;
  views_total: number;
  unique_visitors: number;
  avg_dwell_time_sec: number;
  bounce_rate_bp: number;
  conversion_rate_bp: number;
  ad_impressions: number;
  post_lifecycle_stage: LifecycleStage;
}

export interface Health {
  status: string;
  version: string;
}

/** Respuesta HTTP con su código: la consola distingue 200 de 202 y las repeticiones idempotentes. */
export interface ApiResult<T> {
  status: number;
  body: T;
  replayed: boolean;
  idempotencyKey?: string;
}
