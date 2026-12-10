import { HttpErrorResponse } from '@angular/common/http';

/** Un error de la API ya traducido a lo que la consola muestra. */
export interface ApiProblem {
  status: number;
  code: string;
  title: string;
  message: string;
  details: unknown;
}

/** Título por código de error. El cuerpo es el mensaje de la API, que ya viene en español. */
const TITLES: Record<string, string> = {
  NETWORK: 'Sin conexión con la API',
  UNAUTHORIZED: 'La API rechazó la llave de acceso',
  VALIDATION_ERROR: 'Hay datos con formato inválido',
  SLUG_TAKEN: 'Ese slug ya existe',
  TEMPLATE_NAME_TAKEN: 'Ya hay una plantilla con ese nombre',
  TEMPLATE_NOT_FOUND: 'La plantilla no existe',
  TEMPLATE_TYPE_MISMATCH: 'La plantilla es de otro tipo de contenido',
  TEMPLATE_CHANGE_NOT_ALLOWED: 'Ya no se puede cambiar la plantilla',
  METADATA_CONTRACT_VIOLATION: 'Los metadatos no cumplen el contrato',
  PUBLISHED_EDIT_NOT_ALLOWED: 'No se puede editar este documento',
  DOCUMENT_ARCHIVED: 'El documento está archivado',
  DOCUMENT_NOT_FOUND: 'El documento no existe',
  REVIEW_WARNINGS_NOT_CONFIRMED: 'Confirma las observaciones',
  INVALID_STATUS_FOR_REVIEW: 'No se puede enviar a revisión',
  INVALID_STATUS_FOR_PUBLISH: 'No se puede publicar desde este estado',
  INVALID_STATUS_FOR_ARCHIVE: 'Solo se archiva un documento publicado',
  NO_TEXT_CONTENT: 'No hay texto que revisar',
  DELETE_FORBIDDEN: 'Las publicaciones no se borran',
  STATIC_PIPELINE_UNAVAILABLE: 'No se pudo completar: el pipeline no responde',
  REVIEW_AGENT_UNAVAILABLE: 'El agente de revisión no está disponible',
  ANALYTICS_TIMEOUT: 'La analítica tardó demasiado',
  ANALYTICS_UNAVAILABLE: 'La analítica no está disponible',
  ANALYTICS_INVALID_RESPONSE: 'La analítica respondió fuera de contrato',
  NOT_PUBLISHED: 'El documento no se ha publicado',
  INVALID_RANGE: 'El rango de fechas no es válido',
  IDEMPOTENCY_KEY_REUSED: 'La clave de idempotencia ya se usó con otros datos',
  IDEMPOTENCY_KEY_REQUIRED: 'Falta la clave de idempotencia',
  IMMUTABLE_FIELD: 'Ese campo no se puede cambiar',
  DEFAULT_TEMPLATE_REQUIRED: 'Debe existir una plantilla predeterminada',
  LAST_TEMPLATE: 'No se puede eliminar la última plantilla',
  NO_COMPATIBLE_FALLBACK: 'No hay plantilla de respaldo compatible',
  FALLBACK_TYPE_MISMATCH: 'La plantilla de respaldo es de otro tipo',
  FALLBACK_NOT_FOUND: 'La plantilla de respaldo no existe',
  DUPLICATE_FIELD_KEY: 'Hay un campo repetido en el contrato',
  EMPTY_METADATA_CONTRACT: 'El contrato necesita al menos un campo',
  INVALID_BLOCK_PAYLOAD: 'Un bloque está incompleto',
  INVALID_BLOCK_ORDER: 'El orden de los bloques no es válido',
  UNKNOWN_BLOCK_ID: 'Un bloque ya no existe',
  INVALID_CURSOR: 'El cursor de paginación no es válido',
};

const PROBLEM_LABELS: Record<string, string> = {
  REQUIRED_MISSING: 'falta (obligatorio)',
  TYPE_MISMATCH: 'tipo incorrecto',
  UNKNOWN_FIELD: 'no está en el contrato',
};

export function toProblem(error: unknown): ApiProblem {
  if (error instanceof HttpErrorResponse) {
    if (error.status === 0) {
      return {
        status: 0,
        code: 'NETWORK',
        title: TITLES['NETWORK'],
        message: 'Revisa que cms-core-api esté corriendo en http://localhost:8000.',
        details: null,
      };
    }
    const payload = error.error?.error;
    if (payload && typeof payload.code === 'string') {
      return {
        status: error.status,
        code: payload.code,
        title: TITLES[payload.code] ?? `Error ${error.status}`,
        message: describeDetails(payload.code, payload.message, payload.details),
        details: payload.details,
      };
    }
    return {
      status: error.status,
      code: `HTTP_${error.status}`,
      title: `Error ${error.status}`,
      message: error.message,
      details: null,
    };
  }
  return {
    status: -1,
    code: 'CLIENT',
    title: 'Ocurrió un error en la consola',
    message: error instanceof Error ? error.message : String(error),
    details: null,
  };
}

function describeDetails(code: string, message: string, details: unknown): string {
  if (code === 'METADATA_CONTRACT_VIOLATION' && isRecord(details) && Array.isArray(details['errors'])) {
    const items = (details['errors'] as Record<string, string>[]).map(
      (item) => `${item['field']}: ${PROBLEM_LABELS[item['problem']] ?? item['problem']}`,
    );
    return `${message}. ${items.join(' · ')}`;
  }
  if (code === 'VALIDATION_ERROR' && Array.isArray(details)) {
    const items = (details as Record<string, string>[]).map((item) =>
      item['field'] ? `${item['field']}: ${item['message']}` : item['message'],
    );
    return items.slice(0, 3).join(' · ') || message;
  }
  return message;
}

export function metadataErrors(problem: ApiProblem | null): Record<string, string> {
  const result: Record<string, string> = {};
  if (problem?.code !== 'METADATA_CONTRACT_VIOLATION' || !isRecord(problem.details)) {
    return result;
  }
  for (const item of (problem.details['errors'] as Record<string, string>[]) ?? []) {
    result[item['field']] = PROBLEM_LABELS[item['problem']] ?? item['problem'];
  }
  return result;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}
