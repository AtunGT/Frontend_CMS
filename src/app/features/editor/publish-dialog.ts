import { Component, computed, inject, input, output, signal } from '@angular/core';
import { ApiService, newIdempotencyKey } from '../../core/api.service';
import { ApiProblem, toProblem } from '../../core/api-error';
import { CmsDocument, Template } from '../../core/models';
import { ToastService } from '../../core/toast.service';
import { IconComponent } from '../../shared/icons';
import { requiredProgress } from './work';

/** Diálogo "Publicar con observaciones" (pantalla 05) y confirmación de publicación. */
@Component({
  selector: 'app-publish-dialog',
  imports: [IconComponent],
  template: `
    <div class="dialog-backdrop" (click)="closed.emit()">
      <div class="dialog" role="dialog" aria-modal="true" aria-label="Publicar documento" (click)="$event.stopPropagation()">
        <h2 class="text-heading">
          @if (needsOverride()) {
            ¿Publicar con {{ findings() }} observaciones?
          } @else {
            ¿Publicar «{{ doc().title }}»?
          }
        </h2>
        <p class="text-body text-secondary">
          @if (needsOverride()) {
            El agente dejó observaciones sin resolver. Puedes publicar de todos modos porque el documento cumple el contrato de metadatos.
          } @else {
            El documento pasará a PUBLICADO y el sitio estático se volverá a compilar.
          }
        </p>

        <ul class="checks">
          <li [class.bad]="progress().percent < 100">
            <app-icon [name]="progress().percent < 100 ? 'x' : 'check-circle'" [size]="16" />
            Metadatos requeridos: {{ progress().filled }} de {{ progress().total }} ({{ progress().percent }} %)
          </li>
          <li>
            <app-icon name="lock" [size]="16" />
            La plantilla «{{ template()?.name ?? 'sin plantilla' }}» se congela en el documento:
            allow_published_edit = {{ template()?.allow_published_edit ? 'Sí' : 'No' }}
          </li>
          <li>
            <app-icon name="send" [size]="16" />
            Se avisa al pipeline para compilar el sitio (202 si tarda más de 8 s)
          </li>
        </ul>

        @if (needsOverride()) {
          <label class="checkbox">
            <input type="checkbox" [checked]="override()" (change)="override.set($any($event.target).checked)" />
            <span class="col" style="gap: 2px">
              <span>Confirmo que publico pese a las observaciones</span>
              <span class="text-small text-secondary">Se envía override_review_warnings = true.</span>
            </span>
          </label>
        }

        @if (dirty()) {
          <div class="notice notice-warning">
            <app-icon name="save" />
            <span>Hay cambios sin guardar. Guárdalos antes de publicar: se publica la versión guardada.</span>
          </div>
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

        <span class="text-xs text-tertiary mono">Idempotency-Key: {{ key }}</span>

        <div class="dialog-actions">
          <button class="btn btn-neutral" type="button" (click)="closed.emit()">Cancelar</button>
          <button class="btn" type="button" [disabled]="!canPublish() || busy()" (click)="publish()">
            {{ busy() ? 'Publicando…' : 'Publicar ahora' }}
          </button>
        </div>
      </div>
    </div>
  `,
  styles: `
    .checks {
      display: flex;
      flex-direction: column;
      gap: var(--sds-space-200);
      margin: 0;
      padding: var(--sds-space-400);
      border-radius: var(--sds-radius-200);
      background: var(--sds-color-background-default-secondary);
      list-style: none;
      font-size: 14px;
    }
    .checks li {
      display: flex;
      gap: var(--sds-space-200);
    }
    .checks app-icon {
      margin-top: 1px;
    }
    .checks .bad {
      color: var(--sds-color-text-danger-default);
    }
  `,
})
export class PublishDialogComponent {
  private readonly api = inject(ApiService);
  private readonly toasts = inject(ToastService);

  readonly doc = input.required<CmsDocument>();
  readonly template = input<Template | null>(null);
  readonly dirty = input(false);
  readonly published = output<void>();
  readonly closed = output<void>();

  protected readonly override = signal(false);
  protected readonly busy = signal(false);
  protected readonly problem = signal<ApiProblem | null>(null);
  /** La misma clave en los reintentos: un 503 no se guarda y se puede repetir sin duplicar. */
  protected key = newIdempotencyKey();

  protected readonly findings = computed(() => this.doc().latest_review?.findings.length ?? 0);
  protected readonly needsOverride = computed(() => this.doc().status === 'EN_REVISION' && this.findings() > 0);
  protected readonly progress = computed(() =>
    requiredProgress(this.template()?.metadata_contract ?? [], this.doc().metadata_values),
  );
  protected readonly canPublish = computed(
    () => !this.dirty() && this.progress().percent === 100 && (!this.needsOverride() || this.override()),
  );

  protected async publish(): Promise<void> {
    this.busy.set(true);
    this.problem.set(null);
    try {
      const result = await this.api.publish(this.doc().document_id, this.needsOverride() && this.override(), this.key);
      if (result.replayed) {
        this.toasts.replayed();
      }
      if (result.status === 202) {
        this.toasts.show('warning', 'Publicado; el sitio se está compilando', 'El documento ya está PUBLICADO. La compilación termina en segundo plano.', {
          icon: 'refresh',
          code: '202 Accepted',
        });
      } else {
        this.toasts.show('positive', 'Documento publicado', 'La plantilla quedó congelada y el pipeline compiló el sitio.');
      }
      this.published.emit();
    } catch (error) {
      const problem = toProblem(error);
      this.problem.set(problem);
      if (problem.status > 0 && problem.status < 500) {
        this.key = newIdempotencyKey();
      }
    } finally {
      this.busy.set(false);
    }
  }
}
