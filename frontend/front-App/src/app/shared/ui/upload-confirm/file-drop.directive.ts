import { Directive, output, signal } from '@angular/core';

/**
 * Zone de dépôt par glisser-déposer : émet le premier fichier déposé.
 * La classe `dragging` est posée pendant le survol, pour le retour visuel.
 */
@Directive({
  selector: '[appFileDrop]',
  host: {
    '[class.dragging]': 'dragging()',
    '(dragover)': 'onDragOver($event)',
    '(dragleave)': 'dragging.set(false)',
    '(drop)': 'onDrop($event)',
  },
})
export class FileDrop {
  readonly fileDropped = output<File>();
  protected readonly dragging = signal(false);

  protected onDragOver(event: DragEvent): void {
    if (event.dataTransfer?.types.includes('Files')) {
      event.preventDefault();
      this.dragging.set(true);
    }
  }

  protected onDrop(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(false);
    const file = event.dataTransfer?.files?.[0];
    if (file) {
      this.fileDropped.emit(file);
    }
  }
}
