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
