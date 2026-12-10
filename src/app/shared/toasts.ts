import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ToastService } from '../core/toast.service';
import { IconComponent } from './icons';

/** Pila de avisos en la esquina inferior derecha. */
@Component({
  selector: 'app-toasts',
  imports: [IconComponent],
  template: `
    <div class="stack" aria-live="polite">
      @for (toast of toasts.visible(); track toast.id) {
        <div
          class="notice toast"
          [class.notice-alert]="toast.kind === 'alert'"
          [class.notice-warning]="toast.kind === 'warning'"
          [class.notice-positive]="toast.kind === 'positive'"
          role="status"
        >
          <app-icon [name]="toast.icon" />
          <div class="col grow" style="gap: 4px">
            <span class="notice-title">{{ toast.title }}</span>
            @if (toast.body) {
              <span>{{ toast.body }}</span>
            }
            @if (toast.code) {
              <span class="text-xs mono" style="opacity: 0.75">{{ toast.code }}</span>
            }
          </div>
          <button class="icon-btn" type="button" aria-label="Cerrar aviso" (click)="toasts.dismiss(toast.id)">
            <app-icon name="x" [size]="16" />
          </button>
        </div>
      }
    </div>
  `,
  styles: `
    .stack {
      position: fixed;
      right: 24px;
      bottom: 24px;
      z-index: 60;
      display: flex;
      flex-direction: column;
      gap: 12px;
      width: min(420px, calc(100vw - 48px));
    }
    .toast {
      box-shadow: var(--sds-shadow-500);
      animation: enter 0.18s ease-out;
    }
    .icon-btn {
      color: inherit;
      width: 24px;
      height: 24px;
    }
    @keyframes enter {
      from {
        transform: translateY(8px);
        opacity: 0;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ToastsComponent {
  protected readonly toasts = inject(ToastService);
}
