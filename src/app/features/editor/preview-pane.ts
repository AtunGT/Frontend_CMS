import { Component, computed, input, output, signal } from '@angular/core';
import { CONFIG } from '../../core/config';
import { CONTENT_TYPE_PATH, timeAgo } from '../../core/labels';
import { ContentType } from '../../core/models';
import { PreviewState } from '../../core/live-preview';
import { IconComponent } from '../../shared/icons';
import { WorkBlock } from './work';

/** Mitad derecha de la vista dividida: el HTML que devuelve el servidor de previsualización. */
@Component({
  selector: 'app-preview-pane',
  imports: [IconComponent],
  template: `
    <div class="bar">
      <span class="text-small text-strong">Vista previa</span>
      @if (readonly()) {
        <span class="tag tag-neutral">Solo lectura</span>
      } @else {
        @switch (state()) {
          @case ('open') {
            <span class="tag tag-positive">WebSocket conectado</span>
          }
          @case ('connecting') {
            <span class="tag tag-neutral">Conectando…</span>
          }
          @default {
            <span class="tag tag-danger">Sin conexión</span>
          }
        }
        <span class="text-xs text-tertiary" title="Latido del canal (heartbeat)">
          <app-icon name="activity" [size]="12" /> Latido {{ beat() }}
        </span>
      }
      <span class="spacer"></span>
      <div class="tabs device">
        <button class="tab" type="button" [class.is-active]="device() === 'desktop'" (click)="device.set('desktop')">Escritorio</button>
        <button class="tab" type="button" [class.is-active]="device() === 'mobile'" (click)="device.set('mobile')">Móvil</button>
      </div>
      @if (!readonly()) {
        <button class="icon-btn" type="button" title="Reconectar y volver a enviar" aria-label="Reconectar vista previa" (click)="reconnect.emit()">
          <app-icon name="refresh" [size]="16" />
        </button>
      }
    </div>

    @if (!readonly() && state() === 'closed' && closedReason()) {
      <div class="notice notice-alert slim">
        <app-icon name="wifi" [size]="16" />
        <span>{{ closedReason() }}</span>
      </div>
    }
    @if (warning()) {
      <div class="notice notice-warning slim">
        <app-icon name="alert-triangle" [size]="16" />
        <span>La vista previa no aplicó el último cambio. {{ warning() }}</span>
      </div>
    }

    <div class="stage">
      <div class="browser" [class.mobile]="device() === 'mobile'">
        <div class="url">
          <app-icon name="lock" [size]="12" />
          <span class="truncate">{{ host }}{{ path() }}</span>
        </div>
        <div class="page-body">
          @if (readonly()) {
            <div class="preview-article">
              <article>
                <h1>{{ title() }}</h1>
                @for (block of blocks(); track block.key) {
                  @let p = block.content_payload;
                  @switch (block.block_type) {
                    @case ('HEADING') {
                      <h2>{{ p['text'] }}</h2>
                    }
                    @case ('PARAGRAPH') {
                      <p>{{ p['text'] }}</p>
                    }
                    @case ('QUOTE') {
                      <blockquote>{{ p['text'] }}</blockquote>
                    }
                    @case ('CODE') {
                      <pre><code>{{ p['code'] }}</code></pre>
                    }
                    @case ('LIST') {
                      <ul>
                        @for (item of $any(p['items']); track $index) {
                          <li>{{ item }}</li>
                        }
                      </ul>
                    }
                    @case ('IMAGE') {
                      <img [src]="p['url']" [alt]="p['alt'] ?? ''" />
                    }
                    @default {
                      <section>{{ p['title'] }}</section>
                    }
                  }
                }
              </article>
            </div>
          } @else if (html()) {
            <div class="preview-article" [innerHTML]="html()"></div>
          } @else {
            <p class="text-small text-secondary">Esperando el primer render del servidor de previsualización…</p>
          }
        </div>
      </div>
    </div>
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      min-height: 0;
      background: var(--sds-color-background-default-secondary);
    }
    .bar {
      display: flex;
      align-items: center;
      gap: var(--sds-space-300);
      padding: var(--sds-space-200) var(--sds-space-600);
      border-bottom: 1px solid var(--sds-color-border-default-default);
      background: var(--sds-color-background-default-default);
    }
    .device {
      border-bottom: 0;
    }
    .slim {
      margin: var(--sds-space-300) var(--sds-space-600) 0;
      padding: var(--sds-space-200) var(--sds-space-300);
      align-items: center;
    }
    .stage {
      flex: 1;
      overflow: auto;
      padding: var(--sds-space-600);
    }
    .browser {
      margin: 0 auto;
      max-width: 860px;
      border: 1px solid var(--sds-color-border-default-default);
      border-radius: var(--sds-radius-200);
      background: var(--sds-color-background-default-default);
      box-shadow: var(--sds-shadow-300);
      transition: max-width 0.2s;
    }
    .browser.mobile {
      max-width: 390px;
    }
    .url {
      display: flex;
      align-items: center;
      gap: var(--sds-space-200);
      padding: var(--sds-space-200) var(--sds-space-400);
      border-bottom: 1px solid var(--sds-color-border-default-default);
      color: var(--sds-color-text-default-secondary);
      font-size: 12px;
    }
    .page-body {
      padding: var(--sds-space-600);
    }
  `,
})
export class PreviewPaneComponent {
  readonly state = input<PreviewState>('idle');
  readonly html = input('');
  readonly lastBeat = input<number | null>(null);
  readonly now = input(Date.now());
  readonly warning = input('');
  readonly closedReason = input('');
  readonly readonly = input(false);
  readonly slug = input('');
  readonly contentType = input<ContentType>('DEV_BLOG');
  readonly title = input('');
  readonly blocks = input<WorkBlock[]>([]);
  readonly reconnect = output<void>();

  protected readonly host = CONFIG.publicSiteHost;
  protected readonly device = signal<'desktop' | 'mobile'>('desktop');
  protected readonly beat = computed(() => timeAgo(this.lastBeat(), this.now()));
  protected readonly path = computed(() => `${CONTENT_TYPE_PATH[this.contentType()]}${this.slug()}`);
}
