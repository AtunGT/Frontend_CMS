import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService, newIdempotencyKey } from '../../core/api.service';
import { ApiProblem } from '../../core/api-error';
import { CatalogService } from '../../core/catalog.service';
import { CONTENT_TYPE_LABELS } from '../../core/labels';
import { CONTENT_TYPES, ContentType, METADATA_TYPES, MetadataRule, Template } from '../../core/models';
import { ToastService } from '../../core/toast.service';
import { IconComponent } from '../../shared/icons';
import { DeleteTemplateDialogComponent } from './delete-template-dialog';

interface Draft {
  name: string;
  target_type: ContentType;
  is_default: boolean;
  allow_published_edit: boolean;
  contract: MetadataRule[];
  layout: string;
}

const NAME_PATTERN = /^[\p{L}\p{N}_][\p{L}\p{N}_ .\-]*$/u;
const FIELD_KEY_PATTERN = /^[a-z][a-z0-9_]*$/;
const DEFAULT_LAYOUT = '{\n  "regions": ["header", "main_canvas", "footer"]\n}';

/** Pantalla 07 · Plantillas y contrato de metadatos (solo administradores). */
@Component({
  selector: 'app-templates',
  imports: [FormsModule, IconComponent, DeleteTemplateDialogComponent],
  templateUrl: './templates.html',
  styleUrl: './templates.css',
})
export class TemplatesPage {
  private readonly api = inject(ApiService);
  private readonly toasts = inject(ToastService);
  protected readonly catalog = inject(CatalogService);

  protected readonly contentTypes = CONTENT_TYPES;
  protected readonly typeLabels = CONTENT_TYPE_LABELS;
  protected readonly metadataTypes = METADATA_TYPES;

  protected readonly typeFilter = signal<ContentType | ''>('');
  /** template_id en edición, 'new' al crear, null sin selección. */
  protected readonly selected = signal<string | 'new' | null>(null);
  protected readonly draft = signal<Draft | null>(null);
  /** Sube con cada cambio del borrador (se edita en sitio). */
  protected readonly version = signal(0);
  protected readonly saving = signal(false);
  protected readonly problem = signal<ApiProblem | null>(null);
  protected readonly deleting = signal<Template | null>(null);
  private createKey = newIdempotencyKey();

  protected readonly visible = computed(() => {
    const type = this.typeFilter();
    return this.catalog.templates().filter((template) => !type || template.target_type === type);
  });
  protected readonly current = computed(() => {
    const id = this.selected();
    return id && id !== 'new' ? (this.catalog.byId().get(id) ?? null) : null;
  });
  protected readonly isNew = computed(() => this.selected() === 'new');

  protected readonly errors = computed(() => {
    this.version();
    const draft = this.draft();
    const errors: Record<string, string> = {};
    if (!draft) {
      return errors;
    }
    const name = draft.name.trim();
    if (name.length < 3 || name.length > 80) {
      errors['name'] = 'De 3 a 80 caracteres';
    } else if (!NAME_PATTERN.test(name)) {
      errors['name'] = 'Letras, números, espacios, puntos, guiones y guion bajo';
    }
    if (!draft.contract.length) {
      errors['contract'] = 'El contrato necesita al menos un campo';
    }
    const seen = new Set<string>();
    draft.contract.forEach((rule, index) => {
      if (!FIELD_KEY_PATTERN.test(rule.field_key)) {
        errors[`field-${index}`] = 'Minúsculas, números y guion bajo; empieza con letra';
      } else if (seen.has(rule.field_key)) {
        errors[`field-${index}`] = 'Campo repetido';
      }
      seen.add(rule.field_key);
    });
    try {
      const layout = JSON.parse(draft.layout);
      if (!layout || typeof layout !== 'object' || Array.isArray(layout)) {
        errors['layout'] = 'Debe ser un objeto JSON';
      }
    } catch {
      errors['layout'] = 'JSON inválido';
    }
    return errors;
  });
  protected readonly hasErrors = computed(() => Object.keys(this.errors()).length > 0);

  constructor() {
    this.catalog.load(true).catch((error) => this.toasts.error(error));
  }

  protected select(template: Template): void {
    this.selected.set(template.template_id);
    this.problem.set(null);
    this.draft.set({
      name: template.name,
      target_type: template.target_type,
      is_default: template.is_default,
      allow_published_edit: template.allow_published_edit,
      contract: structuredClone(template.metadata_contract),
      layout: JSON.stringify(template.layout_structure, null, 2),
    });
    this.touch();
  }

  protected startNew(): void {
    this.selected.set('new');
    this.problem.set(null);
    this.createKey = newIdempotencyKey();
    this.draft.set({
      name: '',
      target_type: this.typeFilter() || 'DEV_BLOG',
      is_default: false,
      allow_published_edit: false,
      contract: [{ field_key: 'reading_time', expected_type: 'INT', is_required: true }],
      layout: DEFAULT_LAYOUT,
    });
    this.touch();
  }

  protected cancel(): void {
    this.selected.set(null);
    this.draft.set(null);
    this.problem.set(null);
  }

  protected touch(): void {
    this.version.update((value) => value + 1);
  }

  protected addField(): void {
    this.draft()!.contract.push({ field_key: '', expected_type: 'STRING', is_required: false });
    this.touch();
  }

  protected removeField(index: number): void {
    this.draft()!.contract.splice(index, 1);
    this.touch();
  }

  protected async save(): Promise<void> {
    const draft = this.draft();
    if (!draft || this.hasErrors()) {
      return;
    }
    this.saving.set(true);
    this.problem.set(null);
    const common = {
      name: draft.name.trim(),
      is_default: draft.is_default,
      metadata_contract: draft.contract,
      layout_structure: JSON.parse(draft.layout) as Record<string, unknown>,
    };
    try {
      if (this.isNew()) {
        const result = await this.api.createTemplate(
          { ...common, target_type: draft.target_type, allow_published_edit: draft.allow_published_edit },
          this.createKey,
        );
        if (result.replayed) {
          this.toasts.replayed();
        }
        this.toasts.show('positive', 'Plantilla creada', `«${result.body.name}» ya está disponible para documentos ${draft.target_type}.`);
        await this.reselect(result.body.template_id);
      } else {
        const result = await this.api.updateTemplate(this.current()!.template_id, common);
        this.toasts.show('positive', 'Plantilla guardada', 'Los documentos publicados conservan su copia congelada.');
        await this.reselect(result.body.template_id);
      }
    } catch (error) {
      const problem = this.toasts.error(error);
      this.problem.set(problem);
      if (this.isNew() && problem.status > 0 && problem.status < 500) {
        this.createKey = newIdempotencyKey();
      }
    } finally {
      this.saving.set(false);
    }
  }

  /** Las respuestas de POST y PUT no traen la plantilla completa: se toma del catálogo recargado. */
  private async reselect(templateId: string): Promise<void> {
    await this.catalog.load(true);
    const template = this.catalog.byId().get(templateId);
    if (template) {
      this.select(template);
    } else {
      this.cancel();
    }
  }

  protected async onDeleted(): Promise<void> {
    this.deleting.set(null);
    this.cancel();
    await this.catalog.load(true);
  }
}
