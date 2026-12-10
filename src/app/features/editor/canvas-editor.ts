import { Component, ElementRef, effect, inject, input, model, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { BLOCK_LABELS } from '../../core/labels';
import { BLOCK_TYPES, BlockType, Finding } from '../../core/models';
import { IconComponent } from '../../shared/icons';
import { WorkBlock, WorkDoc, blockSummary, emptyPayload, newKey } from './work';

/** Pestaña "Contenido": el lienzo de bloques (componente "Canvas Block" de los mockups). */
@Component({
  selector: 'app-canvas-editor',
  imports: [FormsModule, IconComponent],
  templateUrl: './canvas-editor.html',
  styleUrl: './canvas-editor.css',
})
export class CanvasEditorComponent {
  private readonly host = inject(ElementRef<HTMLElement>);

  readonly work = input.required<WorkDoc>();
  readonly readonly = input(false);
  readonly findings = input<Map<string, Finding[]>>(new Map());
  readonly selectedKey = model<string | null>(null);
  readonly changed = output<{ structural: boolean }>();

  protected readonly blockTypes = BLOCK_TYPES;
  protected readonly labels = BLOCK_LABELS;
  protected readonly summary = blockSummary;
  protected readonly levels = [2, 3, 4, 5, 6];

  constructor() {
    // Al elegir un bloque desde la pestaña de revisión, se desplaza hasta él.
    effect(() => {
      const key = this.selectedKey();
      if (key) {
        queueMicrotask(() =>
          this.host.nativeElement.querySelector(`[data-key="${key}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }),
        );
      }
    });
  }

  protected order(index: number): string {
    return String(index + 1).padStart(2, '0');
  }

  protected blockFindings(block: WorkBlock): Finding[] {
    return block.block_id ? (this.findings().get(block.block_id) ?? []) : [];
  }

  protected select(block: WorkBlock): void {
    if (!this.readonly()) {
      this.selectedKey.set(block.key);
    }
  }

  protected touch(): void {
    this.changed.emit({ structural: false });
  }

  protected add(type: BlockType): void {
    const blocks = this.work().blocks;
    const block: WorkBlock = { key: newKey(), block_type: type, content_payload: emptyPayload(type), style_config: null };
    const selected = blocks.findIndex((item) => item.key === this.selectedKey());
    blocks.splice(selected >= 0 ? selected + 1 : blocks.length, 0, block);
    this.selectedKey.set(block.key);
    this.changed.emit({ structural: true });
  }

  protected move(index: number, step: -1 | 1, event: Event): void {
    event.stopPropagation();
    const blocks = this.work().blocks;
    const target = index + step;
    if (target < 0 || target >= blocks.length) {
      return;
    }
    [blocks[index], blocks[target]] = [blocks[target], blocks[index]];
    this.changed.emit({ structural: false });
  }

  protected remove(index: number, event: Event): void {
    event.stopPropagation();
    const blocks = this.work().blocks;
    if (blocks.length === 1) {
      return; // la API exige al menos un bloque
    }
    blocks.splice(index, 1);
    this.selectedKey.set(null);
    this.changed.emit({ structural: true });
  }

  protected set(block: WorkBlock, field: string, value: unknown): void {
    block.content_payload[field] = value;
    this.touch();
  }

  protected listText(block: WorkBlock): string {
    return ((block.content_payload['items'] as string[]) ?? []).join('\n');
  }

  protected setList(block: WorkBlock, text: string): void {
    this.set(block, 'items', text.split('\n'));
  }
}
