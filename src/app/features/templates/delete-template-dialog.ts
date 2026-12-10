import { Component, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/api.service';
import { ApiProblem, toProblem } from '../../core/api-error';
import { CatalogService } from '../../core/catalog.service';
import { DocumentStatus, Template } from '../../core/models';
import { ToastService } from '../../core/toast.service';
import { IconComponent } from '../../shared/icons';

/** Pantalla 08 · Eliminar plantilla y reasignar sus borradores (BORRADOR y EN_REVISION). */
@Component({
  selector: 'app-delete-template-dialog',
  imports: [FormsModule, IconComponent],
  template: `
    <div class="dialog-backdrop" (click)="closed.emit()">
      <div class="dialog" role="dialog" aria-modal="true" aria-label="Eliminar plantilla" (click)="$event.stopPropagation()">
        <h2 class="text-heading">¿Eliminar «{{ template().name }}»?</h2>
        <p class="text-body text-secondary">
          @if (drafts() === null) {
            Contando los documentos sin publicar que usan esta plantilla…
          } @else if (drafts() === 0) {
            Ningún borrador ni documento en revisión usa esta plantilla.
          } @else {
            {{ drafts() }} {{ drafts() === 1 ? 'documento sin publicar usa' : 'documentos sin publicar usan' }} esta plantilla
            (BORRADOR o EN_REVISION). Se reasignarán a la plantilla de reserva.
          }
          Los documentos publicados no cambian: conservan su copia congelada.
        </p>

        @if (isLast()) {
          <div class="notice notice-alert">
            <app-icon name="alert-triangle" />
            <span>Es la única plantilla del sistema. La API responderá 409 LAST_TEMPLATE.</span>
          </div>
        } @else {
          @if (template().is_default) {
            <div class="notice notice-warning">
              <app-icon name="star" />
              <span>Es la plantilla predeterminada: la bandera pasa a la plantilla de reserva.</span>
            </div>
          }

          <label class="field">
            <span class="field-label">Plantilla de reserva</span>
            <span class="field-description">Debe ser del mismo tipo de contenido ({{ template().target_type }}).</span>
            <select class="select" [(ngModel)]="fallback">
              <option [ngValue]="null">Automática: la más reciente del mismo tipo</option>
              @for (option of options(); track option.template_id) {
                <option [ngValue]="option.template_id">{{ option.name }}{{ option.is_default ? ' (predeterminada)' : '' }}</option>
              }
            </select>
          </label>

          @if (!options().length && drafts()) {
            <div class="notice notice-alert">
              <app-icon name="alert-triangle" />
              <span>
                No hay otra plantilla {{ template().target_type }} para sus documentos. La API responderá 409
                NO_COMPATIBLE_FALLBACK: crea otra plantilla de ese tipo antes de borrar esta.
              </span>
            </div>
          }
        }

        @if (problem(); as p) {
          <div class="notice notice-alert" role="alert">
            <app-icon name="alert-triangle" />
            <div class="col" style="gap: 4px">
              <span class="notice-title">{{ p.title }}</span>
              <span>{{ p.message }}</span>
              <span class="text-xs mono">{{ p.status }} {{ p.code }}</span>
            </div>
          </div>
        }

        <span class="text-xs text-tertiary mono">
          DELETE /api/v1/templates/{{ template().template_id }}{{ fallback ? '?fallback_template_id=' + fallback : '' }}
        </span>

        <div class="dialog-actions">
          <button class="btn btn-neutral" type="button" (click)="closed.emit()">Cancelar</button>
          <button class="btn btn-danger" type="button" [disabled]="busy()" (click)="remove()">
            {{ busy() ? 'Eliminando…' : drafts() ? 'Eliminar y reasignar' : 'Eliminar' }}
          </button>
        </div>
      </div>
    </div>
  `,
})
export class DeleteTemplateDialogComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly catalog = inject(CatalogService);
  private readonly toasts = inject(ToastService);

  readonly template = input.required<Template>();
  readonly deleted = output<void>();
  readonly closed = output<void>();

  protected fallback: string | null = null;
  protected readonly drafts = signal<number | null>(null);
  protected readonly busy = signal(false);
  protected readonly problem = signal<ApiProblem | null>(null);
  protected readonly isLast = computed(() => this.catalog.templates().length <= 1);
  protected readonly options = computed(() =>
    this.catalog
      .ofType(this.template().target_type)
      .filter((option) => option.template_id !== this.template().template_id),
  );

  ngOnInit(): void {
    this.countDrafts();
  }

  /** GET /documents (endpoint 15) filtrado por plantilla: lo mismo que la API va a reasignar. */
  private async countDrafts(): Promise<void> {
    try {
      const counts = await Promise.all((['BORRADOR', 'EN_REVISION'] as DocumentStatus[]).map((status) => this.count(status)));
      this.drafts.set(counts[0] + counts[1]);
    } catch {
      this.drafts.set(null);
    }
  }

  private async count(status: DocumentStatus): Promise<number> {
    let total = 0;
    let cursor: string | null = null;
    do {
      const page = await this.api.listDocuments({ template_id: this.template().template_id, status, cursor, limit: 100 });
      total += page.items.length;
      cursor = page.next_cursor;
    } while (cursor);
    return total;
  }

  protected async remove(): Promise<void> {
    this.busy.set(true);
    this.problem.set(null);
    try {
      const result = await this.api.deleteTemplate(this.template().template_id, this.fallback);
      const fallback = this.catalog.name(result.body.active_fallback_template_id);
      const count = result.body.reassigned_drafts_count;
      this.toasts.show(
        'positive',
        'Plantilla eliminada',
        count
          ? `${count} ${count === 1 ? 'documento pasó' : 'documentos pasaron'} a «${fallback}».`
          : `La plantilla de reserva es «${fallback}».`,
        { icon: 'trash' },
      );
      this.deleted.emit();
    } catch (error) {
      this.problem.set(toProblem(error));
    } finally {
      this.busy.set(false);
    }
  }
}
