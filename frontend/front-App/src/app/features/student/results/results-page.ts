import { DatePipe } from '@angular/common';
import { httpResource } from '@angular/common/http';
import { Component, computed, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatSelectModule } from '@angular/material/select';
import { RouterLink } from '@angular/router';

import {
  PASSING_GRADE,
  Result,
  SEMESTER_LABELS,
  formatGrade,
  groupBySemester,
} from '../../../shared/domain/results';
import { Term } from '../../../shared/ui/term/term';
import { AsyncData, AsyncState } from '../../../shared/ui/async-state/async-state';

/**
 * Mes résultats (BF11) : notes publiées seulement (RG4), groupées par semestre, avec la moyenne pondérée
 * par les crédits et les crédits acquis. Filtre par année ; « Imprimer » produit un relevé lisible.
 */
@Component({
  selector: 'app-results-page',
  imports: [
    DatePipe,
    RouterLink,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatSelectModule,
    AsyncState,
    AsyncData,
    Term,
  ],
  templateUrl: './results-page.html',
  styleUrls: ['../../../shared/ui/page.scss', './results-page.scss'],
})
export class ResultsPage {
  protected readonly semesterLabels = SEMESTER_LABELS;
  protected readonly formatGrade = formatGrade;
  protected readonly passing = PASSING_GRADE;

  protected readonly results = httpResource<Result[]>(() => '/api/results/my');

  /** Années présentes dans les notes publiées, la plus récente d'abord. */
  protected readonly years = computed(() =>
    this.results.hasValue()
      ? [...new Set(this.results.value().map((r) => r.academicYear))].sort().reverse()
      : [],
  );
  protected readonly year = signal<string | null>(null);

  protected readonly groups = computed(() => {
    if (!this.results.hasValue()) {
      return [];
    }
    const year = this.year();
    return groupBySemester(
      this.results.value().filter((r) => year === null || r.academicYear === year),
    );
  });

  /** Dernière publication, pour « Mis à jour le ». */
  protected readonly lastPublished = computed(() => {
    if (!this.results.hasValue()) {
      return null;
    }
    const dates = this.results
      .value()
      .map((r) => r.publishedAt)
      .filter((d): d is string => !!d)
      .sort();
    return dates.at(-1) ?? null;
  });

  protected print(): void {
    window.print();
  }
}
