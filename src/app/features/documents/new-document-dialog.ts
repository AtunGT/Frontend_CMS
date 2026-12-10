import { ChangeDetectionStrategy, Component, computed, inject, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService, newIdempotencyKey } from '../../core/api.service';
import { ApiProblem, toProblem } from '../../core/api-error';
import { CatalogService } from '../../core/catalog.service';
import { CONTENT_TYPE_LABELS, SLUG_PATTERN, slugify } from '../../core/labels';
import { CONTENT_TYPES, ContentType, DocumentCreated } from '../../core/models';
import { ToastService } from '../../core/toast.service';

/** Pantalla 09 · Nuevo documento: se crea en BORRADOR con un encabezado inicial. */
@Component({
  selector: 'app-new-document-dialog',
  imports: [FormsModule],
  template: `
    <div class="dialog-backdrop" (click)="closed.emit()">
      <form class="dialog" role="dialog" aria-modal="true" aria-label="Nuevo documento" (click)="$event.stopPropagation()" (ngSubmit)="create()">
        <div class="col" style="gap: 4px">
          <h2 class="text-heading">Nuevo documento</h2>
          <p class="text-body text-secondary">Se crea en BORRADOR con un bloque de encabezado inicial.</p>
        </div>

        <label class="field">
          <span class="field-label">Título</span>
          <input class="input" name="title" required minlength="5" maxlength="150" [ngModel]="title()" (ngModelChange)="setTitle($event)" />
          @if (title() && title().trim().length < 5) {
            <span class="field-error">El título necesita al menos 5 caracteres.</span>
          }
        </label>

        <label class="field">
          <span class="field-label">Slug</span>
          @if (slugError()) {
            <span class="field-description">Sugerencia: {{ suggestion() }}</span>
          }
          <input class="input mono" name="slug" required [class.is-invalid]="!!slugError()" [ngModel]="slug()" (ngModelChange)="setSlug($event)" />
          @if (slugError()) {
            <span class="field-error">{{ slugError() }}</span>
          }
        </label>

        <div class="row" style="align-items: flex-start">
          <label class="field grow">
            <span class="field-label">Tipo de contenido</span>
            <select class="select" name="type" [ngModel]="type()" (ngModelChange)="setType($event)">
              @for (item of types; track item) {
                <option [value]="item">{{ item }}</option>
              }
            </select>
          </label>
          <label class="field grow">
            <span class="field-label">Plantilla</span>
            <select class="select" name="template" [ngModel]="templateId()" (ngModelChange)="templateId.set($event)" [disabled]="!templates().length">
              @for (item of templates(); track item.template_id) {
                <option [value]="item.template_id">{{ item.name }}{{ item.is_default ? ' (predeterminada)' : '' }}</option>
              } @empty {
                <option value="">Sin plantillas de este tipo</option>
              }
            </select>
          </label>
        </div>
        <p class="text-small text-tertiary">
          Solo se listan plantillas cuyo target_type coincide con el tipo elegido ({{ typeLabels[type()] }}).
        </p>

        @if (problem(); as p) {
          @if (p.code !== 'SLUG_TAKEN') {
            <div class="notice notice-alert" role="alert">
              <div class="col" style="gap: 4px">
                <span class="notice-title">{{ p.title }}</span>
                <span>{{ p.message }}</span>
              </div>
            </div>
          }
        }

        <div class="dialog-actions">
          <button class="btn btn-neutral" type="button" (click)="closed.emit()">Cancelar</button>
          <button class="btn" type="submit" [disabled]="!canSubmit() || busy()">{{ busy() ? 'Creando…' : 'Crear borrador' }}</button>
        </div>
      </form>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NewDocumentDialogComponent {
  private readonly api = inject(ApiService);
  private readonly catalog = inject(CatalogService);
  private readonly toasts = inject(ToastService);

  readonly created = output<DocumentCreated>();
  readonly closed = output<void>();

  protected readonly types = CONTENT_TYPES;
  protected readonly typeLabels = CONTENT_TYPE_LABELS;
  protected readonly title = signal('');
  protected readonly slug = signal('');
  protected readonly type = signal<ContentType>('DEV_BLOG');
  protected readonly templateId = signal('');
  protected readonly busy = signal(false);
  protected readonly problem = signal<ApiProblem | null>(null);
  private slugTouched = false;
  /** Misma clave mientras el diálogo siga abierto: un reintento tras un error de red no duplica el borrador. */
  private idempotencyKey = newIdempotencyKey();

  protected readonly templates = computed(() => this.catalog.templates().filter((t) => t.target_type === this.type()));
  protected readonly suggestion = computed(() => `${this.slug()}-2`);
  protected readonly slugError = computed(() => {
    const slug = this.slug();
    if (this.problem()?.code === 'SLUG_TAKEN') {
      return 'Ese slug ya existe (409 SLUG_TAKEN)';
    }
    if (slug && !SLUG_PATTERN.test(slug)) {
      return 'Solo minúsculas, números y guiones; sin guion al inicio ni al final.';
    }
    return '';
  });
  protected readonly canSubmit = computed(
    () => this.title().trim().length >= 5 && SLUG_PATTERN.test(this.slug()) && !!this.templateId(),
  );

  constructor() {
    this.catalog.load().then(() => this.pickTemplate());
  }

  protected setTitle(value: string): void {
    this.title.set(value);
    if (!this.slugTouched) {
      this.slug.set(slugify(value));
    }
  }

  protected setSlug(value: string): void {
    this.slugTouched = true;
    this.slug.set(value);
    if (this.problem()?.code === 'SLUG_TAKEN') {
      this.problem.set(null);
      this.idempotencyKey = newIdempotencyKey();
    }
  }

  protected setType(value: ContentType): void {
    this.type.set(value);
    this.pickTemplate();
  }

  private pickTemplate(): void {
    const options = this.templates();
    const preferred = options.find((t) => t.is_default) ?? options[0];
    this.templateId.set(preferred?.template_id ?? '');
  }

  protected async create(): Promise<void> {
    if (!this.canSubmit()) {
      return;
    }
    this.busy.set(true);
    this.problem.set(null);
    const title = this.title().trim();
    try {
      const result = await this.api.createDocument(
        {
          title,
          slug: this.slug(),
          content_type: this.type(),
          template_id: this.templateId(),
          metadata_values: {},
          canvas_blocks: [{ block_type: 'HEADING', order_index: 1, content_payload: { text: title } }],
        },
        this.idempotencyKey,
      );
      if (result.replayed) {
        this.toasts.replayed();
      }
      this.toasts.show('positive', 'Borrador creado', `«${title}» está listo para editarse.`);
      this.created.emit(result.body);
    } catch (error) {
      const problem = toProblem(error);
      this.problem.set(problem);
      if (problem.status !== 0 && problem.status < 500) {
        // Un 4xx no queda guardado como éxito: el siguiente intento lleva clave nueva.
        this.idempotencyKey = newIdempotencyKey();
      }
    } finally {
      this.busy.set(false);
    }
  }
}
