import { HttpClient, httpResource } from '@angular/common/http';
import { Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import {
  FormControl,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar } from '@angular/material/snack-bar';
import { firstValueFrom } from 'rxjs';

import { UserError, toUserError } from '../../../core/errors/user-error';
import {
  ACADEMIC_YEAR_PATTERN,
  CSV_HEADER,
  CSV_TEMPLATE,
  Result,
  ResultImportReport,
  SEMESTERS,
  SEMESTER_LABELS,
  currentAcademicYear,
  formatGrade,
} from '../../../shared/domain/results';
import { AsyncData, AsyncState } from '../../../shared/ui/async-state/async-state';
import { StatusBadge } from '../../../shared/ui/status-badge/status-badge';
import { ErrorNextStep } from '../../../shared/ui/error-next-step/error-next-step';
import { ErrorReference } from '../../../shared/ui/error-reference/error-reference';
import { FormErrorSummary } from '../../../shared/ui/form-error-summary/form-error-summary';
import { StudentPicker } from '../../../shared/ui/student-picker/student-picker';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Taille maximale acceptée par le service (1 Mo). */
export const MAX_CSV_BYTES = 1024 * 1024;

/**
 * Saisie des notes (BF10) pour l'agent de scolarité : une note à la fois ou un fichier CSV entier, toujours en
 * brouillon (invisible pour l'étudiant jusqu'à la publication, RG4). Rapport d'import ligne par ligne.
 */
@Component({
  selector: 'app-grades-page',
  imports: [
    StudentPicker,
    FormErrorSummary,
    ErrorNextStep,
    ErrorReference,
    ReactiveFormsModule,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressBarModule,
    MatSelectModule,
    AsyncState,
    AsyncData,
    StatusBadge,
  ],
  templateUrl: './grades-page.html',
  styleUrls: ['../../../shared/ui/page.scss', './grades-page.scss'],
})
export class GradesPage {
  private readonly http = inject(HttpClient);
  private readonly snackBar = inject(MatSnackBar);
  private readonly fileInput = viewChild<ElementRef<HTMLInputElement>>('csvInput');
  private readonly summary = viewChild(FormErrorSummary);
  protected readonly summaryLabels = {
    studentUserId: 'Étudiant',
    academicYear: 'Année universitaire',
    semester: 'Semestre',
    ueCode: "Code de l'UE",
    ueTitle: "Intitulé de l'UE",
    credits: 'Crédits',
    grade: 'Note / 20',
  };
  protected readonly summaryMessage = (name: string) =>
    this.message(name as keyof typeof this.form.controls);

  protected readonly semesters = SEMESTERS;
  protected readonly semesterLabels = SEMESTER_LABELS;
  protected readonly formatGrade = formatGrade;
  protected readonly csvHeader = CSV_HEADER;

  // ---------- Saisie d'une note ----------

  protected readonly form = inject(NonNullableFormBuilder).group({
    studentUserId: ['', [Validators.required, Validators.pattern(UUID)]],
    academicYear: [
      currentAcademicYear(),
      [Validators.required, Validators.pattern(ACADEMIC_YEAR_PATTERN)],
    ],
    semester: ['S1' as 'S1' | 'S2', Validators.required],
    ueCode: ['', [Validators.required, Validators.maxLength(20)]],
    ueTitle: ['', [Validators.required, Validators.maxLength(200)]],
    credits: [6, [Validators.required, Validators.min(1), Validators.max(30)]],
    grade: [
      '',
      [Validators.required, Validators.pattern(/^(20([.,]0{1,2})?|1?\d([.,]\d{1,2})?)$/)],
    ],
  });
  protected readonly saving = signal(false);
  protected readonly saveError = signal<UserError | null>(null);

  protected message(field: keyof typeof this.form.controls): string {
    const control = this.form.controls[field];
    if (control.hasError('required')) {
      return 'Champ obligatoire.';
    }
    switch (field) {
      case 'studentUserId':
        return 'Choisissez un étudiant dans la liste : tapez son nom ou son matricule.';
      case 'academicYear':
        return 'Format attendu : 2026-2027.';
      case 'credits':
        return 'Entre 1 et 30 crédits.';
      case 'grade':
        return 'Note entre 0 et 20, deux décimales au plus (ex. 14,5).';
      default:
        return 'Trop long.';
    }
  }

  async save(): Promise<void> {
    if (this.saving()) {
      return;
    }
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.summary()?.show();
      setTimeout(() =>
        document
          .querySelector<HTMLElement>('[data-testid="draft-form"] .ng-invalid[formControlName]')
          ?.focus(),
      );
      return;
    }
    const value = this.form.getRawValue();
    this.saving.set(true);
    this.saveError.set(null);
    try {
      const saved = await firstValueFrom(
        this.http.post<Result>('/api/results', {
          ...value,
          ueCode: value.ueCode.trim().toUpperCase(),
          ueTitle: value.ueTitle.trim(),
          grade: Number(value.grade.replace(',', '.')),
        }),
      );
      this.snackBar.open(
        `Note de ${saved.ueCode} enregistrée en brouillon (${formatGrade(saved.grade)} / 20).`,
        'OK',
        { duration: 5000 },
      );
      // La note suivante concerne souvent le même étudiant : on garde l'étudiant, l'année et le semestre.
      this.form.patchValue({ ueCode: '', ueTitle: '', grade: '' });
      this.form.markAsPristine();
      this.form.markAsUntouched();
      // Les notes de cet étudiant s'affichent dessous (même requête si c'était déjà lui).
      if (this.lookup() === saved.studentUserId) {
        this.studentResults.reload();
      } else {
        this.lookupControl.setValue(saved.studentUserId);
      }
    } catch (error) {
      this.saveError.set(toUserError(error));
    } finally {
      this.saving.set(false);
    }
  }

  // ---------- Import CSV ----------

  protected readonly importing = signal(false);
  protected readonly report = signal<ResultImportReport | null>(null);
  protected readonly importError = signal<string | null>(null);
  protected readonly fileName = signal<string | null>(null);

  protected onFile(input: HTMLInputElement): void {
    const file = input.files?.[0];
    input.value = '';
    if (file) {
      void this.importCsv(file);
    }
  }

  async importCsv(file: File): Promise<void> {
    this.report.set(null);
    this.importError.set(null);
    this.fileName.set(file.name);
    if (!file.name.toLowerCase().endsWith('.csv')) {
      this.importError.set(
        'Choisissez un fichier .csv (dans Excel : « Enregistrer sous » puis « CSV UTF-8 »).',
      );
      return;
    }
    if (file.size > MAX_CSV_BYTES) {
      this.importError.set('Le fichier dépasse 1 Mo : découpez-le en plusieurs fichiers.');
      return;
    }
    const body = new FormData();
    body.append('file', file, file.name);
    this.importing.set(true);
    try {
      const report = await firstValueFrom(
        this.http.post<ResultImportReport>('/api/results/import', body),
      );
      this.report.set(report);
      this.snackBar.open(
        `${report.imported} note(s) importée(s) en brouillon, ${report.rejected} ligne(s) à corriger.`,
        'OK',
        { duration: 6000 },
      );
      if (this.lookup()) {
        this.studentResults.reload();
      }
    } catch (error) {
      const failure = toUserError(error);
      this.importError.set(failure.message);
    } finally {
      this.importing.set(false);
    }
  }

  protected chooseFile(): void {
    this.fileInput()?.nativeElement.click();
  }

  /** Modèle CSV prêt à remplir (avec BOM : Excel l'ouvre en UTF-8, accents compris). */
  protected downloadTemplate(): void {
    const blob = new Blob(['﻿' + CSV_TEMPLATE], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'modele-notes.csv';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url));
  }

  // ---------- Notes d'un étudiant ----------

  /** Étudiant consulté (identifiant valide), ou vide. */
  protected readonly lookup = signal('');
  protected readonly studentResults = httpResource<Result[]>(() =>
    UUID.test(this.lookup()) ? `/api/results/student/${this.lookup()}` : undefined,
  );

  /** Champ « Étudiant à consulter » : l'identifiant choisi (ou collé) alimente la liste des notes. */
  protected readonly lookupControl = new FormControl('', { nonNullable: true });

  constructor() {
    this.lookupControl.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe((value) => this.lookup.set(value.trim()));
  }

  protected readonly isUuid = (value: string) => UUID.test(value.trim());
}
