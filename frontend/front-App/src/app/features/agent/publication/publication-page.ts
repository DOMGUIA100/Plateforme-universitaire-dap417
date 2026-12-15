import { HttpClient } from '@angular/common/http';
import { Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { firstValueFrom } from 'rxjs';

import { UserError, toUserError } from '../../../core/errors/user-error';
import {
  ACADEMIC_YEAR_PATTERN,
  ResultPublicationReport,
  SEMESTERS,
  SEMESTER_LABELS,
  Semester,
  currentAcademicYear,
} from '../../../shared/domain/results';
import { ErrorNextStep } from '../../../shared/ui/error-next-step/error-next-step';
import { ErrorReference } from '../../../shared/ui/error-reference/error-reference';

/** « INF411, dap417 ;MAT401 » → ['INF411', 'DAP417', 'MAT401'] (sans doublon). */
export function parseUeCodes(text: string): string[] {
  return [
    ...new Set(
      text
        .split(/[\s,;]+/)
        .map((code) => code.trim().toUpperCase())
        .filter((code) => code.length > 0),
    ),
  ];
}

/**
 * Publication des notes (BF10, RG4, RG5, RG7) : les brouillons d'un semestre (ou de quelques UE) passent à
 * « Publié » ; chaque étudiant concerné reçoit une notification. Action définitive : une étape de confirmation
 * rappelle ce qui va se passer.
 */
@Component({
  selector: 'app-publication-page',
  imports: [
    ErrorNextStep,
    ErrorReference,
    ReactiveFormsModule,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatSelectModule,
  ],
  templateUrl: './publication-page.html',
  styleUrls: ['../../../shared/ui/page.scss', './publication-page.scss'],
})
export class PublicationPage {
  private readonly http = inject(HttpClient);
  private readonly resultBox = viewChild<ElementRef<HTMLElement>>('result');

  protected readonly semesters = SEMESTERS;
  protected readonly semesterLabels = SEMESTER_LABELS;

  protected readonly form = inject(NonNullableFormBuilder).group({
    academicYear: [
      currentAcademicYear(),
      [Validators.required, Validators.pattern(ACADEMIC_YEAR_PATTERN)],
    ],
    semester: ['S1' as Semester, Validators.required],
    ueCodes: [''],
  });

  /** Étape de confirmation affichée. */
  protected readonly confirming = signal(false);
  protected readonly publishing = signal(false);
  protected readonly report = signal<ResultPublicationReport | null>(null);
  protected readonly failure = signal<UserError | null>(null);

  private readonly codesText = signal('');
  protected readonly codes = computed(() => parseUeCodes(this.codesText()));

  constructor() {
    this.form.controls.ueCodes.valueChanges.subscribe((value) => this.codesText.set(value));
  }

  protected askConfirmation(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.report.set(null);
    this.failure.set(null);
    this.setConfirming(true);
  }

  protected cancel(): void {
    this.setConfirming(false);
  }

  /** Pendant la confirmation, le choix ne change plus : le texte affiché est exactement ce qui sera publié. */
  private setConfirming(on: boolean): void {
    this.confirming.set(on);
    if (on) {
      this.form.controls.semester.disable();
    } else {
      this.form.controls.semester.enable();
    }
  }

  async publish(): Promise<void> {
    if (this.publishing()) {
      return;
    }
    const { academicYear, semester } = this.form.getRawValue();
    const codes = this.codes();
    this.publishing.set(true);
    try {
      const report = await firstValueFrom(
        this.http.patch<ResultPublicationReport>('/api/results/publication', {
          academicYear,
          semester,
          ...(codes.length > 0 ? { ueCodes: codes } : {}),
        }),
      );
      this.report.set(report);
    } catch (error) {
      this.failure.set(toUserError(error));
    } finally {
      this.publishing.set(false);
      this.setConfirming(false);
      setTimeout(() => this.resultBox()?.nativeElement.focus());
    }
  }
}
