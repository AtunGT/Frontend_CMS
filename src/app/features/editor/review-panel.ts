import { Component, computed, input, output } from '@angular/core';
import { fullDate } from '../../core/labels';
import { CmsDocument, Finding } from '../../core/models';
import { IconComponent } from '../../shared/icons';

/** Pestaña "Revisión": el dictamen del agente experto (pantalla 05). */
@Component({
  selector: 'app-review-panel',
  imports: [IconComponent],
  template: `
    @let review = doc().latest_review;
    @let status = doc().status;

    @if (status === 'EN_REVISION' && !review) {
      <div class="notice notice-warning">
        <app-icon name="clock" />
        <div class="col" style="gap: 4px">
          <span class="notice-title">Dictamen en camino (202 Accepted)</span>
          <span>El agente sigue revisando. La consola vuelve a consultar el documento cada pocos segundos.</span>
        </div>
      </div>
    } @else if (!review) {
      <div class="card card-pad col empty">
        <app-icon name="check-circle" [size]="32" />
        <span class="text-subheading">Aún no hay dictamen</span>
        <p class="text-small text-secondary">
          El agente experto revisa estilo, estructura, ortografía, tipografía y accesibilidad. El documento pasa a
          EN_REVISION mientras tanto.
        </p>
        @if (status === 'BORRADOR') {
          <button class="btn" type="button" [disabled]="dirty() || busy()" (click)="requestReview.emit()">
            <app-icon name="send" [size]="16" /> {{ busy() ? 'Enviando…' : 'Solicitar revisión' }}
          </button>
          @if (dirty()) {
            <span class="text-small text-secondary">Guarda los cambios antes de pedir la revisión.</span>
          }
        }
      </div>
    } @else {
      <section class="card card-pad col summary">
        <div class="row">
          <span class="text-subheading grow">
            {{ status === 'BORRADOR' ? 'Dictamen anterior' : 'Dictamen del agente de revisión' }}
          </span>
          @if (review.findings.length) {
            <span class="tag tag-warning">{{ review.findings.length }} observaciones</span>
          } @else {
            <span class="tag tag-positive">Sin observaciones</span>
          }
        </div>
        <span class="text-xs text-secondary mono">report_id {{ review.report_id }} · auditado {{ date(review.audited_at) }}</span>
        @if (categories().length) {
          <div class="row wrap">
            @for (item of categories(); track item.name) {
              <span class="tag tag-outline text-xs">{{ item.name }} · {{ item.count }}</span>
            }
          </div>
        }
      </section>

      <div class="col findings">
        @for (finding of review.findings; track $index) {
          <button class="finding card" type="button" [disabled]="!finding.block_id" (click)="focusBlock.emit(finding.block_id!)">
            <div class="row">
              <span class="tag tag-danger text-xs">{{ finding.category ?? 'GENERAL' }}</span>
              <span class="text-xs text-secondary">{{ location(finding) }}</span>
            </div>
            <span class="text-small">{{ finding.issue }}</span>
          </button>
        }
      </div>

      @if (status === 'EN_REVISION') {
        <div class="notice">
          <app-icon name="info" />
          <div class="col" style="gap: 4px">
            <span class="notice-title">Qué puedes hacer ahora</span>
            <span>
              Edita el documento (al guardar vuelve a BORRADOR) o publícalo confirmando las observaciones: solo se
              exige el 100 % de los metadatos requeridos.
            </span>
          </div>
        </div>
        <div class="row actions">
          <button class="btn btn-neutral" type="button" (click)="editAgain.emit()">Editar de nuevo</button>
          <button class="btn" type="button" (click)="publish.emit()">
            {{ review.findings.length ? 'Publicar con observaciones' : 'Publicar' }}
          </button>
        </div>
      } @else if (status === 'BORRADOR') {
        <button class="btn btn-neutral" type="button" [disabled]="dirty() || busy()" (click)="requestReview.emit()">
          <app-icon name="refresh" [size]="16" /> Pedir una revisión nueva
        </button>
      }
    }
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: var(--sds-space-400);
    }
    .empty {
      align-items: center;
      gap: var(--sds-space-300);
      padding: var(--sds-space-800);
      text-align: center;
    }
    .summary {
      gap: var(--sds-space-200);
      background: var(--sds-color-background-default-secondary);
    }
    .wrap {
      flex-wrap: wrap;
      gap: var(--sds-space-200);
    }
    .findings {
      gap: var(--sds-space-200);
    }
    .finding {
      display: flex;
      flex-direction: column;
      gap: var(--sds-space-200);
      padding: var(--sds-space-300) var(--sds-space-400);
      text-align: left;
      cursor: pointer;
    }
    .finding:hover:not(:disabled) {
      border-color: var(--sds-color-border-default-secondary);
    }
    .finding:disabled {
      cursor: default;
    }
    .actions {
      justify-content: flex-end;
    }
  `,
})
export class ReviewPanelComponent {
  readonly doc = input.required<CmsDocument>();
  readonly dirty = input(false);
  readonly busy = input(false);
  readonly requestReview = output<void>();
  readonly focusBlock = output<string>();
  readonly publish = output<void>();
  readonly editAgain = output<void>();

  protected readonly date = fullDate;

  protected readonly categories = computed(() => {
    const counts = new Map<string, number>();
    for (const finding of this.doc().latest_review?.findings ?? []) {
      const name = finding.category ?? 'GENERAL';
      counts.set(name, (counts.get(name) ?? 0) + 1);
    }
    return [...counts].map(([name, count]) => ({ name, count }));
  });

  protected location(finding: Finding): string {
    const index = this.doc().canvas_blocks.findIndex((block) => block.block_id === finding.block_id);
    const parts = [];
    if (index >= 0) {
      parts.push(`Bloque ${String(index + 1).padStart(2, '0')}`);
    }
    if (finding.line) {
      parts.push(`línea ${finding.line}`);
    }
    return parts.join(' · ') || 'Documento';
  }
}
