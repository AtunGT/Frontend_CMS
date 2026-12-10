import { BlockType, ContentType, DocumentStatus, LifecycleStage, MetadataType } from './models';

export const STATUS_LABELS: Record<DocumentStatus, string> = {
  BORRADOR: 'Borrador',
  EN_REVISION: 'En revisión',
  PUBLICADO: 'Publicado',
  ARCHIVADO: 'Archivado',
};

export const STATUS_PLURAL: Record<DocumentStatus, string> = {
  BORRADOR: 'Borradores',
  EN_REVISION: 'En revisión',
  PUBLICADO: 'Publicados',
  ARCHIVADO: 'Archivados',
};

export const CONTENT_TYPE_LABELS: Record<ContentType, string> = {
  DEV_BLOG: 'Blog técnico',
  LANDING_PAGE: 'Landing page',
  LANDING_CV: 'Currículum',
};

/** Prefijo de la ruta pública según el tipo de contenido. */
export const CONTENT_TYPE_PATH: Record<ContentType, string> = {
  DEV_BLOG: '/blog/',
  LANDING_PAGE: '/',
  LANDING_CV: '/cv/',
};

export const BLOCK_LABELS: Record<BlockType, string> = {
  HEADING: 'Encabezado',
  PARAGRAPH: 'Párrafo',
  CODE: 'Código',
  QUOTE: 'Cita',
  LIST: 'Lista',
  IMAGE: 'Imagen',
  SECTION: 'Sección',
};

export const METADATA_TYPE_HINTS: Record<MetadataType, string> = {
  STRING: 'Texto',
  INT: 'Número entero',
  FLOAT: 'Número decimal',
  BOOL: 'Sí / No',
  DATE: 'Fecha AAAA-MM-DD',
  URL: 'Dirección http(s)',
  LIST: 'Lista separada por comas',
};

export const LIFECYCLE_LABELS: Record<LifecycleStage, { title: string; hint: string }> = {
  LANZAMIENTO: { title: 'Lanzamiento', hint: 'Primeros días' },
  CRECIMIENTO: { title: 'Crecimiento', hint: 'Tráfico en aumento' },
  MADUREZ: { title: 'Madurez', hint: 'Tráfico estable' },
  DECLIVE: { title: 'Declive', hint: 'Tráfico a la baja' },
};

const SAME_DAY = new Intl.DateTimeFormat('es-MX', { hour: '2-digit', minute: '2-digit', hour12: false });
const SHORT_DATE = new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short', year: 'numeric' });
const FULL_DATE = new Intl.DateTimeFormat('es-MX', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

/** "Hoy, 10:42", "Ayer, 18:03" o "8 dic 2026". */
export function friendlyDate(value: string | null | undefined): string {
  if (!value) {
    return '—';
  }
  const date = new Date(value);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (date.toDateString() === today.toDateString()) {
    return `Hoy, ${SAME_DAY.format(date)}`;
  }
  if (date.toDateString() === yesterday.toDateString()) {
    return `Ayer, ${SAME_DAY.format(date)}`;
  }
  return SHORT_DATE.format(date).replace('.', '');
}

export function fullDate(value: string | null | undefined): string {
  return value ? FULL_DATE.format(new Date(value)).replace('.', '') : '—';
}

export function timeAgo(from: number | null, now: number): string {
  if (from === null) {
    return 'sin latido aún';
  }
  const seconds = Math.max(0, Math.round((now - from) / 1000));
  if (seconds < 60) {
    return `hace ${seconds} s`;
  }
  return `hace ${Math.round(seconds / 60)} min`;
}

/** Puntos base a porcentaje: 3450 → "34.50 %". */
export function basisPoints(value: number): string {
  return `${(value / 100).toFixed(2)} %`;
}

export function duration(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return minutes ? `${minutes} min ${rest} s` : `${rest} s`;
}

export function thousands(value: number): string {
  return new Intl.NumberFormat('es-MX').format(value);
}

/** Convierte un título en un slug válido para la API (^[a-z0-9]+(-[a-z0-9]+)*$). */
export function slugify(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 160);
}

export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
