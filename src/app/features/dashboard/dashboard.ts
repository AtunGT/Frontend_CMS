import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { CatalogService } from '../../core/catalog.service';
import { STATUS_PLURAL, friendlyDate } from '../../core/labels';
import { DocumentPage, DocumentSummary, STATUSES } from '../../core/models';
import { ToastService } from '../../core/toast.service';
import { IconComponent } from '../../shared/icons';
import { StatusBadgeComponent } from '../../shared/status-badge';

/** Panel: resumen por estado y lo que necesita atención. */
@Component({
  selector: 'app-dashboard',
  imports: [RouterLink, IconComponent, StatusBadgeComponent],
  template: `
    <div class="page">
      <div class="page-header">
        <div class="col">
          <h1 class="text-heading">Hola, {{ firstName() }}</h1>
          <p class="text-small text-secondary">Resumen del contenido administrado por cms-core-api.</p>
        </div>
        <a class="btn" routerLink="/documentos"><app-icon name="file-text" [size]="16" /> Ir a documentos</a>
      </div>

      <div class="kpi-grid">
        @for (status of statuses; track status) {
          <a class="card kpi link-card" [routerLink]="status === 'EN_REVISION' ? '/revisiones' : '/documentos'">
            <span class="text-small text-secondary">{{ plural[status] }}</span>
            <span class="kpi-value">{{ counts()?.[status] ?? '—' }}</span>
          </a>
        }
      </div>

      <div class="columns">
        <section class="card">
          <div class="card-head">
            <span class="text-subheading">Requieren atención</span>
            <a class="text-small text-secondary" routerLink="/revisiones">Ver revisiones</a>
          </div>
          @for (doc of inReview(); track doc.document_id) {
            <a class="item" [routerLink]="['/documentos', doc.document_id]">
              <div class="col grow" style="gap: 2px">
                <span class="text-small text-strong truncate">{{ doc.title }}</span>
                <span class="text-xs text-secondary">
                  {{ doc.findings_count === null ? 'Dictamen en camino' : doc.findings_count + ' observaciones' }} · {{ date(doc.updated_at) }}
                </span>
              </div>
              <app-status-badge [status]="doc.status" />
            </a>
          } @empty {
            <p class="empty text-small">Nada pendiente de revisión.</p>
          }
        </section>

        <section class="card">
          <div class="card-head">
            <span class="text-subheading">Borradores recientes</span>
            <a class="text-small text-secondary" routerLink="/documentos">Ver todos</a>
          </div>
          @for (doc of drafts(); track doc.document_id) {
            <a class="item" [routerLink]="['/documentos', doc.document_id]">
              <div class="col grow" style="gap: 2px">
                <span class="text-small text-strong truncate">{{ doc.title }}</span>
                <span class="text-xs text-secondary mono truncate">/{{ doc.slug }}</span>
              </div>
              <span class="text-xs text-secondary">{{ date(doc.updated_at) }}</span>
            </a>
          } @empty {
            <p class="empty text-small">No hay borradores.</p>
          }
        </section>

        <section class="card">
          <div class="card-head">
            <span class="text-subheading">Plantillas</span>
            @if (auth.isAdmin()) {
              <a class="text-small text-secondary" routerLink="/plantillas">Administrar</a>
            }
          </div>
          <div class="col facts">
            <span class="text-small">{{ catalog.templates().length }} plantillas disponibles</span>
            <span class="text-small">
              Predeterminada: <strong>{{ catalog.defaultTemplate()?.name ?? '—' }}</strong>
            </span>
            <span class="text-small text-secondary">
              Los documentos nuevos usan la predeterminada si coincide con su tipo de contenido.
            </span>
          </div>
        </section>
      </div>
    </div>
  `,
  styles: `
    .link-card {
      text-decoration: none;
    }
    .link-card:hover {
      border-color: var(--sds-color-border-default-secondary);
    }
    .columns {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: var(--sds-space-400);
      align-items: start;
    }
    .card-head {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      padding: var(--sds-space-400);
      border-bottom: 1px solid var(--sds-color-border-default-default);
    }
    .item {
      display: flex;
      align-items: center;
      gap: var(--sds-space-300);
      padding: var(--sds-space-300) var(--sds-space-400);
      border-bottom: 1px solid var(--sds-color-border-default-default);
      text-decoration: none;
    }
    .item:last-child {
      border-bottom: 0;
    }
    .item:hover {
      background: var(--sds-color-background-default-secondary);
    }
    .empty {
      padding: var(--sds-space-400);
      color: var(--sds-color-text-default-secondary);
    }
    .facts {
      padding: var(--sds-space-400);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DashboardPage {
  private readonly api = inject(ApiService);
  private readonly toasts = inject(ToastService);
  protected readonly auth = inject(AuthService);
  protected readonly catalog = inject(CatalogService);

  protected readonly statuses = STATUSES;
  protected readonly plural = STATUS_PLURAL;
  protected readonly date = friendlyDate;
  protected readonly counts = signal<DocumentPage['status_counts'] | null>(null);
  protected readonly inReview = signal<DocumentSummary[]>([]);
  protected readonly drafts = signal<DocumentSummary[]>([]);
  protected readonly firstName = computed(() => this.auth.user()?.name.split(' ')[0] ?? '');

  constructor() {
    this.load();
  }

  private async load(): Promise<void> {
    try {
      const [review, drafts] = await Promise.all([
        this.api.listDocuments({ status: 'EN_REVISION', limit: 5 }),
        this.api.listDocuments({ status: 'BORRADOR', limit: 5 }),
        this.catalog.load(),
      ]);
      this.inReview.set(review.items);
      this.drafts.set(drafts.items);
      this.counts.set(review.status_counts);
    } catch (error) {
      this.toasts.error(error);
    }
  }
}
