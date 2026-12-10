import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { ApiProblem, toProblem } from '../../core/api-error';
import { LIFECYCLE_LABELS, basisPoints, duration, fullDate, thousands } from '../../core/labels';
import { DocumentSummary, LIFECYCLE, Metrics } from '../../core/models';
import { ToastService } from '../../core/toast.service';
import { IconComponent, IconName } from '../../shared/icons';
import { StatusBadgeComponent } from '../../shared/status-badge';

interface Card {
  label: string;
  value: string;
  detail: string;
  icon: IconName;
}

/** Pantalla 06 · Métricas del documento (endpoint 14, sin caché: cada consulta va al servicio analítico). */
@Component({
  selector: 'app-metrics',
  imports: [FormsModule, RouterLink, IconComponent, StatusBadgeComponent],
  templateUrl: './metrics.html',
  styleUrl: './metrics.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MetricsPage {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  private readonly toasts = inject(ToastService);

  readonly id = input<string>();

  protected readonly stages = LIFECYCLE;
  protected readonly stageLabels = LIFECYCLE_LABELS;
  protected readonly fullDate = fullDate;
  protected readonly published = signal<DocumentSummary[]>([]);
  protected readonly metrics = signal<Metrics | null>(null);
  protected readonly loading = signal(false);
  protected readonly problem = signal<ApiProblem | null>(null);
  protected readonly listLoaded = signal(false);
  protected dateFrom = '';
  protected dateTo = '';

  protected readonly current = computed(() => this.published().find((doc) => doc.document_id === this.id()) ?? null);

  protected readonly cards = computed<Card[]>(() => {
    const m = this.metrics();
    if (!m) {
      return [];
    }
    return [
      { label: 'Vistas totales', value: thousands(m.views_total), detail: 'views_total', icon: 'eye' },
      { label: 'Visitantes únicos', value: thousands(m.unique_visitors), detail: 'unique_visitors', icon: 'users' },
      { label: 'Tiempo medio de lectura', value: duration(m.avg_dwell_time_sec), detail: `avg_dwell_time_sec = ${m.avg_dwell_time_sec}`, icon: 'clock' },
      { label: 'Tasa de rebote', value: basisPoints(m.bounce_rate_bp), detail: `bounce_rate_bp = ${m.bounce_rate_bp}`, icon: 'log-out' },
      { label: 'Tasa de conversión', value: basisPoints(m.conversion_rate_bp), detail: `conversion_rate_bp = ${m.conversion_rate_bp}`, icon: 'check-circle' },
      { label: 'Impresiones de anuncios', value: thousands(m.ad_impressions), detail: 'ad_impressions', icon: 'monitor' },
    ];
  });

  /** Embudo calculado con las métricas agregadas (la API no entrega series por día). */
  protected readonly funnel = computed(() => {
    const m = this.metrics();
    if (!m) {
      return [];
    }
    const conversions = Math.round((m.unique_visitors * m.conversion_rate_bp) / 10000);
    const max = Math.max(m.views_total, 1);
    return [
      { label: 'Vistas totales', value: m.views_total, ratio: m.views_total / max },
      { label: 'Visitantes únicos', value: m.unique_visitors, ratio: m.unique_visitors / max },
      { label: `Conversiones (${basisPoints(m.conversion_rate_bp)} de los visitantes)`, value: conversions, ratio: conversions / max },
    ].map((step) => ({ ...step, text: thousands(step.value) }));
  });

  protected readonly stageIndex = computed(() => {
    const stage = this.metrics()?.post_lifecycle_stage;
    return stage ? LIFECYCLE.indexOf(stage) : -1;
  });

  constructor() {
    this.loadList();
    effect(() => {
      const id = this.id();
      untracked(() => {
        this.metrics.set(null);
        this.problem.set(null);
        if (id) {
          this.fetch();
        }
      });
    });
  }

  private async loadList(): Promise<void> {
    try {
      const [published, archived] = await Promise.all([
        this.api.listDocuments({ status: 'PUBLICADO', limit: 100 }),
        this.api.listDocuments({ status: 'ARCHIVADO', limit: 100 }),
      ]);
      this.published.set([...published.items, ...archived.items]);
      if (!this.id() && this.published().length) {
        this.router.navigate(['/metricas', this.published()[0].document_id], { replaceUrl: true });
      }
    } catch (error) {
      this.toasts.error(error);
    } finally {
      this.listLoaded.set(true);
    }
  }

  protected choose(id: string): void {
    this.router.navigate(['/metricas', id]);
  }

  protected async fetch(): Promise<void> {
    const id = this.id();
    if (!id) {
      return;
    }
    this.loading.set(true);
    this.problem.set(null);
    try {
      this.metrics.set(await this.api.metrics(id, this.dateFrom || null, this.dateTo || null));
    } catch (error) {
      this.problem.set(toProblem(error));
      this.metrics.set(null);
    } finally {
      this.loading.set(false);
    }
  }
}
