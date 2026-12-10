import { signal } from '@angular/core';

export type PreviewState = 'idle' | 'connecting' | 'open' | 'closed';

export interface PreviewDelta {
  delta_canvas_blocks: Record<string, unknown>[];
  delta_metadata_values: Record<string, unknown>;
}

const CLOSE_MESSAGES: Record<number, string> = {
  4401: 'La API rechazó la X-API-Key de la vista previa (4401).',
  4404: 'El documento ya no existe (4404).',
  4409: 'El documento ya no admite edición: se publicó o archivó mientras la vista previa estaba abierta (4409).',
};

/**
 * Cliente del endpoint 8 (WebSocket de la vista dividida).
 *
 * La sesión del servidor trabaja sobre una copia en memoria del documento guardado. Un bloque nuevo
 * recibe allí un block_id que la consola no conoce, y un bloque eliminado ya no se puede volver a
 * eliminar. Por eso, después de enviar altas o bajas, el siguiente cambio abre una sesión nueva y
 * manda el estado completo; los cambios de texto en bloques existentes viajan por la misma sesión.
 */
export class LivePreview {
  readonly state = signal<PreviewState>('idle');
  readonly html = signal<string>('');
  readonly lastBeat = signal<number | null>(null);
  readonly warning = signal<string>('');
  readonly closedReason = signal<string>('');
  readonly sessionId = signal<string>('');

  private socket: WebSocket | null = null;
  private pending: PreviewDelta | null = null;
  private skipNextPreview = false;
  private sessionHasUnknownBlocks = false;
  private disposed = false;

  constructor(private readonly url: string) {}

  connect(initial: PreviewDelta | null = null): void {
    this.teardown();
    this.pending = initial;
    this.sessionHasUnknownBlocks = false;
    this.state.set('connecting');
    this.closedReason.set('');
    const socket = new WebSocket(this.url);
    this.socket = socket;

    socket.onmessage = (event) => {
      if (socket !== this.socket) {
        return;
      }
      this.handle(JSON.parse(event.data as string));
    };
    socket.onclose = (event) => {
      if (socket !== this.socket || this.disposed) {
        return;
      }
      this.socket = null;
      this.state.set('closed');
      this.closedReason.set(CLOSE_MESSAGES[event.code] ?? 'Se perdió la conexión con la vista previa.');
    };
  }

  /** Envía el estado actual del editor. */
  sync(delta: PreviewDelta, hasStructuralChanges: boolean): void {
    if (this.state() !== 'open' || this.sessionHasUnknownBlocks) {
      this.connect(delta);
      this.sessionHasUnknownBlocks = hasStructuralChanges;
      return;
    }
    this.send(delta);
    this.sessionHasUnknownBlocks = hasStructuralChanges;
  }

  dispose(): void {
    this.disposed = true;
    this.teardown();
  }

  private send(delta: PreviewDelta): void {
    this.socket?.send(JSON.stringify({ type: 'delta', session_id: this.sessionId(), ...delta }));
  }

  private handle(message: Record<string, unknown>): void {
    switch (message['type']) {
      case 'session_opened':
        this.sessionId.set(String(message['session_id']));
        this.state.set('open');
        this.lastBeat.set(Date.now());
        if (this.pending) {
          // El servidor manda primero el render del documento guardado; el nuestro llega después.
          this.skipNextPreview = true;
          const pending = this.pending;
          this.pending = null;
          this.send(pending);
          this.sessionHasUnknownBlocks = pending.delta_canvas_blocks.some(
            (block) => !block['block_id'] || block['deleted'] === true,
          );
        }
        break;
      case 'preview': {
        this.lastBeat.set(Date.now());
        if (this.skipNextPreview) {
          this.skipNextPreview = false;
          break;
        }
        const payload = (message['rendered_preview_payload'] ?? {}) as Record<string, unknown>;
        this.html.set(String(payload['html'] ?? ''));
        this.warning.set('');
        break;
      }
      case 'heartbeat':
      case 'pong':
        this.lastBeat.set(Date.now());
        break;
      case 'error':
        // Si el error responde a nuestro cambio, el render guardado tampoco llegará a sustituirse.
        this.skipNextPreview = false;
        this.sessionHasUnknownBlocks = true;
        this.warning.set(`${message['code']}: ${message['message']}`);
        break;
    }
  }

  private teardown(): void {
    const socket = this.socket;
    this.socket = null;
    if (socket && socket.readyState <= WebSocket.OPEN) {
      socket.close();
    }
  }
}
