import { BlockType, CanvasBlock, CanvasBlockIn, CmsDocument, MetadataRule, MetadataType, MetadataValues } from '../../core/models';

/** Bloque en edición. key identifica el bloque en la consola aunque todavía no tenga block_id. */
export interface WorkBlock {
  key: string;
  block_id?: string;
  block_type: BlockType;
  content_payload: Record<string, unknown>;
  style_config: Record<string, unknown> | null;
}

/** Copia de trabajo del documento: lo que el editor cambia antes de guardar. */
export interface WorkDoc {
  title: string;
  slug: string;
  template_id: string;
  metadata: MetadataValues;
  /** Texto tal como se escribió en cada campo de metadatos (para mostrar errores sin perderlo). */
  metaInputs: Record<string, string>;
  metaErrors: Record<string, string>;
  blocks: WorkBlock[];
}

let counter = 0;
export const newKey = () => `local-${++counter}`;

export function toWork(doc: CmsDocument): WorkDoc {
  const metaInputs: Record<string, string> = {};
  for (const [key, value] of Object.entries(doc.metadata_values)) {
    metaInputs[key] = Array.isArray(value) ? value.join(', ') : String(value);
  }
  return {
    title: doc.title,
    slug: doc.slug,
    template_id: doc.template_id,
    metadata: structuredClone(doc.metadata_values),
    metaInputs,
    metaErrors: {},
    blocks: doc.canvas_blocks.map((block: CanvasBlock) => ({
      key: block.block_id,
      block_id: block.block_id,
      block_type: block.block_type,
      content_payload: structuredClone(block.content_payload),
      style_config: block.style_config ? structuredClone(block.style_config) : null,
    })),
  };
}

export function emptyPayload(type: BlockType): Record<string, unknown> {
  switch (type) {
    case 'HEADING':
      return { text: 'Nuevo encabezado', level: 2 };
    case 'PARAGRAPH':
    case 'QUOTE':
      return { text: '' };
    case 'CODE':
      return { language: 'bash', code: '' };
    case 'LIST':
      return { items: [] };
    case 'IMAGE':
      return { url: '', alt: '' };
    case 'SECTION':
      return { title: 'Nueva sección' };
  }
}

/** Limpia el contenido antes de enviarlo: quita renglones vacíos de las listas. */
export function cleanPayload(block: WorkBlock): Record<string, unknown> {
  const payload = { ...block.content_payload };
  if (block.block_type === 'LIST') {
    payload['items'] = ((payload['items'] as string[]) ?? []).map((item) => item.trim()).filter(Boolean);
  }
  return payload;
}

export function blocksForSave(work: WorkDoc): CanvasBlockIn[] {
  return work.blocks.map((block, index) => ({
    ...(block.block_id ? { block_id: block.block_id } : {}),
    block_type: block.block_type,
    order_index: index + 1,
    content_payload: cleanPayload(block),
    style_config: block.style_config,
  }));
}

/** Texto corto de un bloque para la vista compacta del lienzo. */
export function blockSummary(block: WorkBlock): string {
  const p = block.content_payload;
  switch (block.block_type) {
    case 'CODE':
      return String(p['code'] ?? '');
    case 'LIST':
      return ((p['items'] as string[]) ?? []).map((item) => `• ${item}`).join('\n');
    case 'IMAGE':
      return `${p['url'] || 'Sin URL'}${p['alt'] ? ` · alt: «${p['alt']}»` : ''}`;
    case 'SECTION':
      return String(p['title'] ?? '');
    default:
      return String(p['text'] ?? '');
  }
}

// -- metadatos --------------------------------------------------------------------------------

/** Convierte lo escrito en un campo al tipo que pide el contrato. */
export function parseMetadata(type: MetadataType, raw: string): { value?: unknown; error?: string } {
  const text = raw.trim();
  if (!text) {
    return {};
  }
  switch (type) {
    case 'INT': {
      const value = Number(text);
      return Number.isInteger(value) ? { value } : { error: 'Debe ser un número entero' };
    }
    case 'FLOAT': {
      const value = Number(text);
      return Number.isFinite(value) ? { value } : { error: 'Debe ser un número' };
    }
    case 'DATE':
      return /^\d{4}-\d{2}-\d{2}$/.test(text) && !Number.isNaN(Date.parse(text))
        ? { value: text }
        : { error: 'Usa el formato AAAA-MM-DD' };
    case 'URL':
      try {
        const url = new URL(text);
        return url.protocol === 'http:' || url.protocol === 'https:'
          ? { value: text }
          : { error: 'Debe empezar con http:// o https://' };
      } catch {
        return { error: 'No es una dirección válida' };
      }
    case 'LIST':
      return { value: text.split(',').map((item) => item.trim()).filter(Boolean) };
    case 'BOOL':
      return { value: text === 'true' };
    default:
      return { value: raw };
  }
}

export function requiredProgress(contract: MetadataRule[], values: MetadataValues) {
  const required = contract.filter((rule) => rule.is_required);
  const filled = required.filter((rule) => values[rule.field_key] !== undefined && values[rule.field_key] !== null);
  return {
    total: required.length,
    filled: filled.length,
    missing: required.filter((rule) => !filled.includes(rule)).map((rule) => rule.field_key),
    percent: required.length ? Math.round((filled.length / required.length) * 100) : 100,
  };
}
