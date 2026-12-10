import { Component, HostListener, OnDestroy, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { ApiProblem, metadataErrors } from '../../core/api-error';
import { CatalogService } from '../../core/catalog.service';
import { CONFIG } from '../../core/config';
import { HasUnsavedChanges } from '../../core/guards';
import { LivePreview, PreviewDelta } from '../../core/live-preview';
import { SLUG_PATTERN, friendlyDate } from '../../core/labels';
import { CmsDocument, DocumentUpdate, Finding } from '../../core/models';
import { ToastService } from '../../core/toast.service';
import { ConfirmDialogComponent } from '../../shared/confirm-dialog';
import { IconComponent } from '../../shared/icons';
import { StatusBadgeComponent } from '../../shared/status-badge';
import { CanvasEditorComponent } from './canvas-editor';
import { MetadataFormComponent } from './metadata-form';
import { PreviewPaneComponent } from './preview-pane';
import { PublishDialogComponent } from './publish-dialog';
import { ReviewPanelComponent } from './review-panel';
import { WorkDoc, blocksForSave, cleanPayload, requiredProgress, toWork } from './work';

type Tab = 'contenido' | 'metadatos' | 'revision';

/**
 * Pantallas 03, 04, 05 y 10 · Editor con vista dividida.
 * Izquierda: bloques, metadatos y dictamen. Derecha: vista previa por WebSocket (endpoint 8).
 */
@Component({
  selector: 'app-editor',
  imports: [
    RouterLink,
    IconComponent,
    StatusBadgeComponent,
    ConfirmDialogComponent,
    CanvasEditorComponent,
    MetadataFormComponent,
    ReviewPanelComponent,
    PreviewPaneComponent,
    PublishDialogComponent,
  ],
  templateUrl: './editor.html',
  styleUrl: './editor.css',
})
export class EditorPage implements HasUnsavedChanges, OnDestroy {
  private readonly api = inject(ApiService);
  private readonly toasts = inject(ToastService);
  protected readonly catalog = inject(CatalogService);

  /** :id de la ruta. */
  readonly id = input.required<string>();

  protected readonly doc = signal<CmsDocument | null>(null);
  protected readonly work = signal<WorkDoc | null>(null);
  /** Sube con cada cambio en la copia de trabajo (que se edita en sitio). */
  protected readonly version = signal(0);
  private readonly savedVersion = signal(0);
  protected readonly loading = signal(true);
  protected readonly loadError = signal('');
  protected readonly tab = signal<Tab>('contenido');
  protected readonly selectedKey = signal<string | null>(null);
  protected readonly saving = signal(false);
  protected readonly reviewing = signal(false);
  protected readonly archiving = signal(false);
  protected readonly publishOpen = signal(false);
  protected readonly archiveOpen = signal(false);
  protected readonly saveProblem = signal<ApiProblem | null>(null);
  protected readonly preview = signal<LivePreview | null>(null);
  protected readonly now = signal(Date.now());
  protected readonly friendlyDate = friendlyDate;

  private syncTimer: ReturnType<typeof setTimeout> | undefined;
  private pollTimer: ReturnType<typeof setInterval> | undefined;
  private readonly clock = setInterval(() => this.now.set(Date.now()), 1000);

  protected readonly dirty = computed(() => this.version() !== this.savedVersion());
  protected readonly status = computed(() => this.doc()?.status);
  protected readonly editable = computed(() => {
    const doc = this.doc();
    if (!doc) {
      return false;
    }
    if (doc.status === 'BORRADOR' || doc.status === 'EN_REVISION') {
      return true;
    }
    return doc.status === 'PUBLICADO' && !!doc.frozen_template?.allow_published_edit;
  });
  protected readonly canChangeTemplate = computed(() => this.status() === 'BORRADOR' || this.status() === 'EN_REVISION');
  protected readonly frozen = computed(() => {
    const doc = this.doc();
    return doc && (doc.status === 'PUBLICADO' || doc.status === 'ARCHIVADO') ? doc.frozen_template : null;
  });
  protected readonly template = computed(() => {
    this.version();
    const work = this.work();
    return work ? (this.catalog.byId().get(work.template_id) ?? null) : null;
  });
  protected readonly savedTemplate = computed(() => {
    const doc = this.doc();
    return doc ? (this.catalog.byId().get(doc.template_id) ?? null) : null;
  });
  protected readonly contract = computed(() => this.frozen()?.metadata_contract ?? this.template()?.metadata_contract ?? []);
  protected readonly contractSource = computed(() => {
    const frozen = this.frozen();
    if (frozen) {
      return `Plantilla congelada: «${this.catalog.name(frozen.source_template_id)}»`;
    }
    return this.template() ? `«${this.template()!.name}»` : 'Plantilla eliminada';
  });
  protected readonly templateOptions = computed(() =>
    this.catalog.templates().filter((template) => template.target_type === this.doc()?.content_type),
  );
  protected readonly progress = computed(() => {
    this.version();
    return requiredProgress(this.contract(), this.work()?.metadata ?? {});
  });
  /** Lo guardado es lo que se publica: el progreso para publicar usa los valores guardados. */
  protected readonly savedProgress = computed(() =>
    requiredProgress(this.savedTemplate()?.metadata_contract ?? [], this.doc()?.metadata_values ?? {}),
  );
  protected readonly findingsByBlock = computed(() => {
    const map = new Map<string, Finding[]>();
    for (const finding of this.doc()?.latest_review?.findings ?? []) {
      if (finding.block_id) {
        map.set(finding.block_id, [...(map.get(finding.block_id) ?? []), finding]);
      }
    }
    return map;
  });
  protected readonly findingsCount = computed(() => this.doc()?.latest_review?.findings.length ?? 0);
  protected readonly validationIssue = computed(() => {
    this.version();
    const work = this.work();
    if (!work) {
      return '';
    }
    const title = work.title.trim().length;
    if (title < 5 || title > 150) {
      return 'El título debe tener de 5 a 150 caracteres';
    }
    if (!SLUG_PATTERN.test(work.slug)) {
      return 'El slug no es válido';
    }
    if (Object.keys(work.metaErrors).length) {
      return 'Hay metadatos con formato inválido';
    }
    return '';
  });
  protected readonly apiMetaErrors = computed(() => metadataErrors(this.saveProblem()));

  constructor() {
    effect(() => {
      const id = this.id();
      untracked(() => this.load(id));
    });
  }

  ngOnDestroy(): void {
    this.preview()?.dispose();
    clearTimeout(this.syncTimer);
    clearInterval(this.pollTimer);
    clearInterval(this.clock);
  }

  hasUnsavedChanges(): boolean {
    return this.dirty();
  }

  @HostListener('window:beforeunload', ['$event'])
  protected beforeUnload(event: BeforeUnloadEvent): void {
    if (this.dirty()) {
      event.preventDefault();
    }
  }

  // -- carga ----------------------------------------------------------------------------------

  private async load(id: string): Promise<void> {
    this.loading.set(true);
    this.loadError.set('');
    try {
      await this.catalog.load();
      this.applyDoc(await this.api.getDocument(id));
    } catch (error) {
      this.loadError.set(this.toasts.error(error).title);
    } finally {
      this.loading.set(false);
    }
  }

  private applyDoc(doc: CmsDocument): void {
    const selectedIndex = this.work()?.blocks.findIndex((block) => block.key === this.selectedKey()) ?? -1;
    const work = toWork(doc);
    this.doc.set(doc);
    this.work.set(work);
    this.version.update((value) => value + 1);
    this.savedVersion.set(this.version());
    this.saveProblem.set(null);
    this.selectedKey.set(selectedIndex >= 0 ? (work.blocks[selectedIndex]?.key ?? null) : null);
    this.connectPreview();
    if (doc.status === 'EN_REVISION' && !doc.latest_review) {
      this.startPolling();
    }
  }

  // -- vista previa ---------------------------------------------------------------------------

  private connectPreview(): void {
    this.preview()?.dispose();
    if (!this.editable()) {
      this.preview.set(null);
      return;
    }
    const preview = new LivePreview(this.api.livePreviewUrl(this.doc()!.document_id));
    preview.connect();
    this.preview.set(preview);
  }

  protected reconnectPreview(): void {
    const preview = this.preview();
    if (!preview) {
      return;
    }
    preview.connect(this.dirty() ? this.buildDelta() : null);
  }

  /** Estado completo del editor respecto al documento guardado. */
  private buildDelta(): PreviewDelta {
    const doc = this.doc()!;
    const work = this.work()!;
    const current = new Set(work.blocks.map((block) => block.block_id).filter(Boolean));
    const blocks: Record<string, unknown>[] = doc.canvas_blocks
      .filter((block) => !current.has(block.block_id))
      .map((block) => ({ block_id: block.block_id, deleted: true }));
    work.blocks.forEach((block, index) =>
      blocks.push({
        ...(block.block_id ? { block_id: block.block_id } : {}),
        block_type: block.block_type,
        order_index: index + 1,
        content_payload: cleanPayload(block),
        style_config: block.style_config,
      }),
    );
    const metadata: Record<string, unknown> = { ...work.metadata };
    for (const key of Object.keys(doc.metadata_values)) {
      if (!(key in work.metadata)) {
        metadata[key] = null;
      }
    }
    return { delta_canvas_blocks: blocks, delta_metadata_values: metadata };
  }

  protected onChanged(): void {
    this.version.update((value) => value + 1);
    clearTimeout(this.syncTimer);
    this.syncTimer = setTimeout(() => {
      const preview = this.preview();
      if (preview) {
        const delta = this.buildDelta();
        const structural = delta.delta_canvas_blocks.some((block) => !block['block_id'] || block['deleted']);
        preview.sync(delta, structural);
      }
    }, 400);
  }

  protected onTemplateChange(templateId: string): void {
    this.work()!.template_id = templateId;
    this.onChanged();
  }

  // -- acciones -------------------------------------------------------------------------------

  protected async save(): Promise<void> {
    const doc = this.doc();
    const work = this.work();
    if (!doc || !work || this.validationIssue()) {
      return;
    }
    this.saving.set(true);
    this.saveProblem.set(null);
    const body: DocumentUpdate = {
      title: work.title.trim(),
      slug: work.slug,
      metadata_values: work.metadata,
      canvas_blocks: blocksForSave(work),
    };
    if (this.canChangeTemplate()) {
      body.template_id = work.template_id;
    }
    try {
      const result = await this.api.updateDocument(doc.document_id, body);
      if (result.status === 202) {
        this.toasts.show('warning', 'Guardado; el sitio se está recompilando', 'El pipeline tardó más de 8 s y termina en segundo plano.', {
          icon: 'refresh',
          code: '202 Accepted',
        });
      } else if (result.body.recompilation_triggered) {
        this.toasts.show('positive', 'Cambios publicados', 'Se guardaron y el pipeline recompiló el sitio.');
      } else {
        this.toasts.show('positive', 'Cambios guardados');
      }
      if (doc.status === 'EN_REVISION' && result.body.status === 'BORRADOR') {
        this.toasts.show('message', 'El documento volvió a BORRADOR', 'Pide una revisión nueva cuando termines.');
      }
      this.applyDoc(await this.api.getDocument(doc.document_id));
    } catch (error) {
      const problem = this.toasts.error(error);
      this.saveProblem.set(problem);
      if (['METADATA_CONTRACT_VIOLATION', 'SLUG_TAKEN', 'TEMPLATE_TYPE_MISMATCH'].includes(problem.code)) {
        this.tab.set('metadatos');
      } else if (problem.code === 'INVALID_BLOCK_PAYLOAD') {
        const order = (problem.details as Record<string, number> | null)?.['order_index'];
        this.tab.set('contenido');
        this.selectedKey.set(work.blocks[(order ?? 1) - 1]?.key ?? null);
      }
    } finally {
      this.saving.set(false);
    }
  }

  protected async requestReview(): Promise<void> {
    const doc = this.doc();
    if (!doc || this.dirty()) {
      return;
    }
    this.reviewing.set(true);
    try {
      const result = await this.api.submitReview(doc.document_id);
      if (result.replayed) {
        this.toasts.replayed();
      }
      this.doc.set({ ...doc, status: result.body.status, latest_review: result.body.latest_review });
      this.tab.set('revision');
      if (result.status === 202) {
        this.toasts.show('warning', 'Dictamen en camino', 'El agente sigue revisando. El documento queda EN_REVISION y te avisaremos cuando llegue.', {
          code: '202 Accepted',
        });
        this.startPolling();
      } else {
        this.announceReview(result.body.latest_review?.findings.length ?? 0);
      }
    } catch (error) {
      this.toasts.error(error);
    } finally {
      this.reviewing.set(false);
    }
  }

  private announceReview(findings: number): void {
    if (findings) {
      this.toasts.show('warning', 'Dictamen recibido', `El agente dejó ${findings} observaciones.`, { icon: 'alert-triangle' });
    } else {
      this.toasts.show('positive', 'Dictamen recibido', 'El agente no encontró observaciones.');
    }
  }

  /** El dictamen llega por el callback (endpoint 10): se vuelve a pedir el documento hasta que aparezca. */
  private startPolling(): void {
    if (this.pollTimer) {
      return;
    }
    this.pollTimer = setInterval(async () => {
      const current = this.doc();
      if (!current) {
        return;
      }
      try {
        const fresh = await this.api.getDocument(current.document_id);
        if (fresh.latest_review || fresh.status !== 'EN_REVISION') {
          clearInterval(this.pollTimer);
          this.pollTimer = undefined;
          this.doc.update((doc) =>
            doc ? { ...doc, status: fresh.status, latest_review: fresh.latest_review, updated_at: fresh.updated_at } : doc,
          );
          if (fresh.latest_review) {
            this.announceReview(fresh.latest_review.findings.length);
          }
        }
      } catch {
        // Se vuelve a intentar en el siguiente ciclo.
      }
    }, CONFIG.reviewPollMs);
  }

  protected async onPublished(): Promise<void> {
    this.publishOpen.set(false);
    await this.load(this.id());
  }

  protected async archive(): Promise<void> {
    const doc = this.doc();
    if (!doc) {
      return;
    }
    this.archiving.set(true);
    try {
      const result = await this.api.archive(doc.document_id);
      if (result.replayed) {
        this.toasts.replayed();
      }
      this.toasts.show('message', 'Documento archivado', 'ARCHIVADO es terminal: ya no se edita, publica ni borra.', { icon: 'archive' });
      this.archiveOpen.set(false);
      await this.load(doc.document_id);
    } catch (error) {
      this.toasts.error(error);
    } finally {
      this.archiving.set(false);
    }
  }

  protected focusBlock(blockId: string): void {
    this.tab.set('contenido');
    this.selectedKey.set(blockId);
  }

  protected publishBlocker(): string {
    if (this.dirty()) {
      return 'Guarda los cambios antes de publicar';
    }
    const progress = this.savedProgress();
    if (progress.percent < 100) {
      return `Faltan metadatos requeridos: ${progress.missing.join(', ')}`;
    }
    return '';
  }
}
