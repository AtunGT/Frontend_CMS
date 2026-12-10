import { Component, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { METADATA_TYPE_HINTS, SLUG_PATTERN } from '../../core/labels';
import { MetadataRule, Template } from '../../core/models';
import { IconComponent } from '../../shared/icons';
import { WorkDoc, parseMetadata, requiredProgress } from './work';

/** Pestaña "Metadatos": formulario generado a partir del contrato de la plantilla (pantalla 04). */
@Component({
  selector: 'app-metadata-form',
  imports: [FormsModule, IconComponent],
  templateUrl: './metadata-form.html',
  styleUrl: './metadata-form.css',
})
export class MetadataFormComponent {
  readonly work = input.required<WorkDoc>();
  readonly contract = input.required<MetadataRule[]>();
  readonly contractSource = input('');
  readonly readonly = input(false);
  readonly canChangeTemplate = input(false);
  readonly templates = input<Template[]>([]);
  readonly apiErrors = input<Record<string, string>>({});
  readonly slugTaken = input(false);
  readonly changed = output<void>();
  readonly templateChange = output<string>();

  protected readonly hints = METADATA_TYPE_HINTS;

  protected progress() {
    return requiredProgress(this.contract(), this.work().metadata);
  }

  protected unknownKeys(): string[] {
    const known = new Set(this.contract().map((rule) => rule.field_key));
    return Object.keys(this.work().metadata).filter((key) => !known.has(key));
  }

  protected titleError(): string {
    const length = this.work().title.trim().length;
    return length < 5 ? 'El título necesita al menos 5 caracteres' : length > 150 ? 'Máximo 150 caracteres' : '';
  }

  protected slugError(): string {
    if (this.slugTaken()) {
      return 'Ese slug ya existe (409 SLUG_TAKEN)';
    }
    return SLUG_PATTERN.test(this.work().slug) ? '' : 'Solo minúsculas, números y guiones';
  }

  protected fieldError(rule: MetadataRule): string {
    const work = this.work();
    return (
      work.metaErrors[rule.field_key] ||
      this.apiErrors()[rule.field_key] ||
      (rule.is_required && work.metadata[rule.field_key] === undefined ? 'Requerido para publicar' : '')
    );
  }

  protected setDocField(field: 'title' | 'slug', value: string): void {
    this.work()[field] = value;
    this.changed.emit();
  }

  protected setText(rule: MetadataRule, value: unknown): void {
    // Los campos numéricos entregan number (o null si el texto no es un número).
    const raw = value === null || value === undefined ? '' : String(value);
    const work = this.work();
    work.metaInputs[rule.field_key] = raw;
    const parsed = parseMetadata(rule.expected_type, raw);
    delete work.metaErrors[rule.field_key];
    if (parsed.error) {
      work.metaErrors[rule.field_key] = parsed.error;
      delete work.metadata[rule.field_key];
    } else if (parsed.value === undefined) {
      delete work.metadata[rule.field_key];
    } else {
      work.metadata[rule.field_key] = parsed.value;
    }
    this.changed.emit();
  }

  protected setBool(rule: MetadataRule, value: boolean): void {
    this.work().metadata[rule.field_key] = value;
    this.changed.emit();
  }

  protected clear(key: string): void {
    const work = this.work();
    delete work.metadata[key];
    delete work.metaInputs[key];
    delete work.metaErrors[key];
    this.changed.emit();
  }

  protected inputType(rule: MetadataRule): string {
    switch (rule.expected_type) {
      case 'INT':
      case 'FLOAT':
        return 'number';
      case 'DATE':
        return 'date';
      case 'URL':
        return 'url';
      default:
        return 'text';
    }
  }
}
