import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { CatalogService } from '../../core/catalog.service';
import { CONTENT_TYPE_LABELS, STATUS_LABELS, STATUS_PLURAL, friendlyDate } from '../../core/labels';
import { CONTENT_TYPES, ContentType, DocumentCreated, DocumentPage, DocumentStatus, DocumentSummary, STATUSES } from '../../core/models';
import { ToastService } from '../../core/toast.service';
import { ConfirmDialogComponent } from '../../shared/confirm-dialog';
import { IconComponent, IconName } from '../../shared/icons';
import { StatusBadgeComponent } from '../../shared/status-badge';
import { NewDocumentDialogComponent } from './new-document-dialog';

const KPI_ICONS: Record<DocumentStatus, IconName> = {
  BORRADOR: 'file-text',
  EN_REVISION: 'clock',
  PUBLICADO: 'check-circle',
  ARCHIVADO: 'archive',
};

const KPI_HINTS: Record<DocumentStatus, string> = {
  BORRADOR: 'Editables',
  EN_REVISION: 'Esperando dictamen o con observaciones',
  PUBLICADO: 'Visibles en el sitio',
  ARCHIVADO: 'Solo lectura',
};

/**
 * Pantalla 02 · Documentos. También sirve la ruta /revisiones con el estado fijo en EN_REVISION.
 * Usa el endpoint 15 (GET /documents) con paginación por cursor.
 */
@Component({
  selector: 'app-documents',
  imports: [FormsModule, RouterLink, IconComponent, StatusBadgeComponent, NewDocumentDialogComponent, ConfirmDialogComponent],
  templateUrl: './documents.html',
  styleUrl: './documents.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DocumentsPage {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  private readonly toasts = inject(ToastService);
  protected readonly catalog = inject(CatalogService);

  // Datos de la ruta (withComponentInputBinding).
  readonly fixedStatus = input<DocumentStatus | undefined>();
  readonly heading = input<string>();
  readonly subheading = input<string>();
  readonly q = input<string | undefined>();

  protected readonly statuses = STATUSES;
  protected readonly types = CONTENT_TYPES;
  protected readonly statusLabels = STATUS_LABELS;
  protected readonly statusPlural = STATUS_PLURAL;
  protected readonly typeLabels = CONTENT_TYPE_LABELS;
  protected readonly kpiIcons = KPI_ICONS;
  protected readonly kpiHints = KPI_HINTS;
  protected readonly friendlyDate = friendlyDate;

  protected readonly status = signal<DocumentStatus | null>(null);
  protected readonly type = signal<ContentType | null>(null);
  protected readonly templateId = signal<string | null>(null);
  protected readonly items = signal<DocumentSummary[]>([]);
  protected readonly counts = signal<DocumentPage['status_counts'] | null>(null);
  protected readonly nextCursor = signal<string | null>(null);
  protected readonly loading = signal(true);
  protected readonly loadError = signal('');
  protected readonly creating = signal(false);
  protected readonly toDelete = signal<DocumentSummary | null>(null);
  protected readonly deleting = signal(false);

  protected readonly activeStatus = computed(() => this.fixedStatus() ?? this.status());
  protected readonly total = computed(() => {
    const counts = this.counts();
    if (!counts) {
      return 0;
    }
    const status = this.activeStatus();
    return status ? counts[status] : STATUSES.reduce((sum, item) => sum + counts[item], 0);
  });
  protected readonly filtersApplied = computed(() => !!(this.type() || this.templateId() || this.q()));

  constructor() {
    this.catalog.load().catch((error) => this.toasts.error(error));
    // Vuelve a consultar cuando cambian los filtros o la búsqueda de la barra superior.
    effect(() => {
      const query = {
        status: this.activeStatus(),
        content_type: this.type(),
        template_id: this.templateId(),
        q: this.q(),
      };
      untracked(() => this.fetch(query, false));
    });
  }

  private lastQuery: Record<string, unknown> = {};

  private async fetch(query: Record<string, unknown>, append: boolean): Promise<void> {
    this.lastQuery = query;
    this.loading.set(true);
    this.loadError.set('');
    try {
      const page = await this.api.listDocuments({ ...query, cursor: append ? this.nextCursor() : null, limit: 20 });
      if (query !== this.lastQuery) {
        return; // llegó tarde: ya hay otra consulta en curso
      }
      this.items.update((current) => (append ? [...current, ...page.items] : page.items));
      this.nextCursor.set(page.next_cursor);
      this.counts.set(page.status_counts);
    } catch (error) {
      this.loadError.set(this.toasts.error(error).title);
    } finally {
      this.loading.set(false);
    }
  }

  protected loadMore(): void {
    this.fetch(this.lastQuery, true);
  }

  protected reload(): void {
    this.fetch(this.lastQuery, false);
  }

  protected setStatus(status: DocumentStatus | null): void {
    this.status.set(status);
  }

  protected clearFilters(): void {
    this.type.set(null);
    this.templateId.set(null);
    if (this.q()) {
      this.router.navigate([], { queryParams: {} });
    }
  }

  protected onCreated(created: DocumentCreated): void {
    this.creating.set(false);
    this.router.navigate(['/documentos', created.document_id]);
  }

  protected async confirmDelete(): Promise<void> {
    const document = this.toDelete();
    if (!document) {
      return;
    }
    this.deleting.set(true);
    try {
      await this.api.deleteDocument(document.document_id);
      this.toasts.show('positive', 'Borrador eliminado', `«${document.title}» se eliminó definitivamente.`);
      this.toDelete.set(null);
      this.reload();
    } catch (error) {
      this.toasts.error(error);
    } finally {
      this.deleting.set(false);
    }
  }

  protected canDelete(document: DocumentSummary): boolean {
    return document.status === 'BORRADOR' || document.status === 'EN_REVISION';
  }

  protected hasMetrics(document: DocumentSummary): boolean {
    return document.status === 'PUBLICADO' || document.status === 'ARCHIVADO';
  }
}
