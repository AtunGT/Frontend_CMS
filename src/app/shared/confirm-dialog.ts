import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

/** Diálogo de confirmación para acciones que no se pueden deshacer. */
@Component({
  selector: 'app-confirm-dialog',
  template: `
    <div class="dialog-backdrop" (click)="cancel.emit()">
      <div class="dialog" role="alertdialog" aria-modal="true" [attr.aria-label]="title()" (click)="$event.stopPropagation()">
        <h2 class="text-heading">{{ title() }}</h2>
        <p class="text-body text-secondary">{{ message() }}</p>
        <ng-content />
        <div class="dialog-actions">
          <button class="btn btn-neutral" type="button" (click)="cancel.emit()">Cancelar</button>
          <button class="btn" [class.btn-danger]="danger()" type="button" [disabled]="busy()" (click)="confirm.emit()">
            {{ busy() ? 'Procesando…' : confirmLabel() }}
          </button>
        </div>
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ConfirmDialogComponent {
  readonly title = input.required<string>();
  readonly message = input('');
  readonly confirmLabel = input('Confirmar');
  readonly danger = input(false);
  readonly busy = input(false);
  readonly confirm = output<void>();
  readonly cancel = output<void>();
}
