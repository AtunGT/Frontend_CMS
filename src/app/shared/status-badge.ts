import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { STATUS_LABELS } from '../core/labels';
import { DocumentStatus } from '../core/models';

const SCHEME: Record<DocumentStatus, string> = {
  BORRADOR: '',
  EN_REVISION: 'tag-warning',
  PUBLICADO: 'tag-positive',
  ARCHIVADO: 'tag-danger',
};

/** Etiqueta de estado del documento (componente "Status Badge" de los mockups). */
@Component({
  selector: 'app-status-badge',
  template: `<span class="tag" [class]="scheme()">{{ label() }}</span>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StatusBadgeComponent {
  readonly status = input.required<DocumentStatus>();
  protected readonly label = computed(() => STATUS_LABELS[this.status()]);
  protected readonly scheme = computed(() => `tag ${SCHEME[this.status()]}`);
}
