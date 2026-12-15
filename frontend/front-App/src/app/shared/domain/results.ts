import { Schemas } from '../../core/api/api-models';

export type Result = Schemas['Result'];
export type Semester = Schemas['Semester'];

export const SEMESTERS: readonly Semester[] = ['S1', 'S2'];
export const SEMESTER_LABELS: Record<Semester, string> = { S1: 'Semestre 1', S2: 'Semestre 2' };

/** Note à partir de laquelle une UE est acquise (sur 20). */
export const PASSING_GRADE = 10;

export interface SemesterGroup {
  academicYear: string;
  semester: Semester;
  results: Result[];
  /** Moyenne pondérée par les crédits, arrondie au centième ; null sans crédit. */
  average: number | null;
  creditsEarned: number;
  creditsTotal: number;
}

/** Moyenne pondérée par les crédits, au centième près. */
export function weightedAverage(results: readonly Result[]): number | null {
  const credits = results.reduce((sum, r) => sum + r.credits, 0);
  if (credits === 0) {
    return null;
  }
  const total = results.reduce((sum, r) => sum + r.grade * r.credits, 0);
  return Math.round((total / credits) * 100) / 100;
}

/** Notes groupées par année (la plus récente d'abord) puis par semestre, UE triées par code. */
export function groupBySemester(results: readonly Result[]): SemesterGroup[] {
  const groups = new Map<string, Result[]>();
  for (const result of results) {
    const key = `${result.academicYear}|${result.semester}`;
    groups.set(key, [...(groups.get(key) ?? []), result]);
  }
  return [...groups.entries()]
    .map(([key, items]) => {
      const [academicYear, semester] = key.split('|') as [string, Semester];
      const sorted = [...items].sort((a, b) => a.ueCode.localeCompare(b.ueCode));
      return {
        academicYear,
        semester,
        results: sorted,
        average: weightedAverage(sorted),
        creditsEarned: sorted
          .filter((r) => r.grade >= PASSING_GRADE)
          .reduce((s, r) => s + r.credits, 0),
        creditsTotal: sorted.reduce((s, r) => s + r.credits, 0),
      };
    })
    .sort((a, b) =>
      a.academicYear === b.academicYear
        ? a.semester.localeCompare(b.semester)
        : b.academicYear.localeCompare(a.academicYear),
    );
}

/** « 14,5 » : note au format français, sans zéros inutiles. */
export function formatGrade(grade: number): string {
  return new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 }).format(grade);
}

export type ResultImportReport = Schemas['ResultImportReport'];
export type ResultPublicationReport = Schemas['ResultPublicationReport'];

/** Format de l'année universitaire du contrat. */
export const ACADEMIC_YEAR_PATTERN = /^20\d{2}-20\d{2}$/;

/** Année universitaire en cours : elle commence en septembre (« 2026-2027 » de septembre 2026 à août 2027). */
export function currentAcademicYear(now: Date = new Date()): string {
  const start = now.getMonth() >= 8 ? now.getFullYear() : now.getFullYear() - 1;
  return `${start}-${start + 1}`;
}

/** En-tête obligatoire du fichier d'import (séparateur « ; »). */
export const CSV_HEADER = 'studentUserId;academicYear;semester;ueCode;ueTitle;credits;grade';

/** Modèle à télécharger : en-tête et une ligne d'exemple. */
export const CSV_TEMPLATE =
  `${CSV_HEADER}\n` +
  '5b1e8c62-3f4a-4d2b-9c1e-7a6b5c4d3e2f;2026-2027;S1;INF411;Architecture orientée services;6;14,5\n';
