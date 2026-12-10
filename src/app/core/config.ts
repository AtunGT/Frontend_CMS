/**
 * Configuración de la consola.
 *
 * En desarrollo, `ng serve` reenvía /api y /health a http://localhost:8000 (proxy.conf.json),
 * así que la consola usa rutas relativas y no hace falta configurar CORS en la API.
 */
export const CONFIG = {
  /** Origen de la API. Vacío = el mismo origen de la consola (pasa por el proxy). */
  apiBaseUrl: '',
  /** Valor de la variable API_KEY de cms-core-api. Vacío si la API no pide X-API-Key. */
  apiKey: '',
  /** Dominio del sitio estático que muestran la vista previa y los enlaces. */
  publicSiteHost: 'sitio.cms.local',
  /** Cada cuánto se consulta /health para la etiqueta de estado de la barra superior. */
  healthIntervalMs: 30_000,
  /** Cada cuánto se vuelve a pedir el documento mientras el dictamen llega por callback (202). */
  reviewPollMs: 4_000,
};
