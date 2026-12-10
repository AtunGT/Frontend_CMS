import { Injectable, computed, inject, signal } from '@angular/core';
import { ApiService } from './api.service';
import { ContentType, Template } from './models';

/** Catálogo de plantillas compartido por la lista, el editor y los diálogos. */
@Injectable({ providedIn: 'root' })
export class CatalogService {
  private readonly api = inject(ApiService);
  readonly templates = signal<Template[]>([]);
  readonly loaded = signal(false);
  private pending: Promise<Template[]> | null = null;

  readonly byId = computed(() => new Map(this.templates().map((template) => [template.template_id, template])));
  readonly defaultTemplate = computed(() => this.templates().find((template) => template.is_default) ?? null);

  /** Carga las plantillas una vez; con force vuelve a pedirlas. */
  load(force = false): Promise<Template[]> {
    if (this.loaded() && !force) {
      return Promise.resolve(this.templates());
    }
    if (!this.pending || force) {
      this.pending = this.api
        .allTemplates()
        .then((items) => {
          this.templates.set(items);
          this.loaded.set(true);
          return items;
        })
        .finally(() => (this.pending = null));
    }
    return this.pending;
  }

  ofType(type: ContentType): Template[] {
    return this.templates().filter((template) => template.target_type === type);
  }

  name(templateId: string): string {
    return this.byId().get(templateId)?.name ?? 'Plantilla eliminada';
  }
}
