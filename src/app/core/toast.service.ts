import { Injectable, signal } from '@angular/core';
import { ApiProblem, toProblem } from './api-error';
import { IconName } from '../shared/icons';

export type ToastKind = 'message' | 'positive' | 'warning' | 'alert';

export interface Toast {
  id: number;
  kind: ToastKind;
  title: string;
  body: string;
  icon: IconName;
  at: Date;
  code?: string;
}

const DEFAULT_ICONS: Record<ToastKind, IconName> = {
  message: 'info',
  positive: 'check-circle',
  warning: 'clock',
  alert: 'alert-triangle',
};

/** Avisos de la consola: los visibles en pantalla y el historial de la campana. */
@Injectable({ providedIn: 'root' })
export class ToastService {
  readonly visible = signal<Toast[]>([]);
  readonly history = signal<Toast[]>([]);
  readonly unread = signal(0);
  private nextId = 1;

  show(kind: ToastKind, title: string, body = '', options: { icon?: IconName; code?: string; sticky?: boolean } = {}) {
    const toast: Toast = {
      id: this.nextId++,
      kind,
      title,
      body,
      icon: options.icon ?? DEFAULT_ICONS[kind],
      at: new Date(),
      code: options.code,
    };
    this.visible.update((items) => [...items.slice(-3), toast]);
    this.history.update((items) => [toast, ...items].slice(0, 30));
    this.unread.update((count) => count + 1);
    if (!options.sticky) {
      setTimeout(() => this.dismiss(toast.id), kind === 'alert' ? 9000 : 6000);
    }
    return toast;
  }

  /** Muestra un error de la API con su título y el mensaje que devolvió. */
  error(error: unknown): ApiProblem {
    const problem = toProblem(error);
    const icon: IconName = problem.code.startsWith('ANALYTICS')
      ? 'bar-chart'
      : problem.code === 'PUBLISHED_EDIT_NOT_ALLOWED' || problem.code === 'DOCUMENT_ARCHIVED'
        ? 'lock'
        : 'alert-triangle';
    this.show('alert', problem.title, problem.message, { icon, code: `${problem.status} ${problem.code}` });
    return problem;
  }

  /** Aviso para una respuesta repetida con la misma Idempotency-Key. */
  replayed(): void {
    this.show('positive', 'Este cambio ya se había aplicado', 'Se muestra la respuesta original; no se creó ni modificó nada nuevo.', {
      code: 'Idempotent-Replayed: true',
    });
  }

  dismiss(id: number): void {
    this.visible.update((items) => items.filter((item) => item.id !== id));
  }

  markRead(): void {
    this.unread.set(0);
  }
}
