import { StudentDocument } from '../../../shared/domain/documents';
import type { Enrollment } from './next-action';
import { progressSteps } from './progress';

const doc = (docType: string, complianceStatus = 'EN_ATTENTE') =>
  ({ id: docType, docType, complianceStatus, uploadedAt: '2026-12-01T08:00:00Z' }) as StudentDocument;
const ALL = ['CNI', 'BACCALAUREAT', 'RELEVE_NOTES', 'PHOTO'].map((t) => doc(t));
const enrollment = (status: string) => ({ id: 'e1', status }) as Enrollment;

describe('progressSteps', () => {
  it('attend les données de base avant de répondre', () => {
    expect(progressSteps({ hasProfile: null, documents: [], enrollment: null, payments: [] })).toBeNull();
    expect(progressSteps({ hasProfile: true, documents: [], enrollment: undefined, payments: [] })).toBeNull();
  });

  it('commence par le profil pour un nouveau compte', () => {
    const steps = progressSteps({ hasProfile: false, documents: [], enrollment: null, payments: [] })!;
    expect(steps.map((s) => s.state)).toEqual(['current', 'todo', 'todo', 'todo', 'todo']);
    expect(steps[1].detail).toBe('0 / 4 déposées');
  });

  it('signale les pièces refusées et renvoie vers le dossier quand une demande existe', () => {
    const steps = progressSteps({
      hasProfile: true,
      documents: [...ALL.slice(0, 3), doc('PHOTO', 'NON_CONFORME')],
      enrollment: enrollment('INCOMPLET'),
      payments: [],
    })!;
    expect(steps[1]).toMatchObject({ state: 'current', detail: '4 / 4 déposées, 1 refusée', link: '/etudiant/dossier' });
    expect(steps[2].state).toBe('done');
  });

  it('passe au paiement puis à la validation', () => {
    const steps = progressSteps({
      hasProfile: true,
      documents: ALL,
      enrollment: enrollment('EN_COURS_VERIFICATION'),
      payments: [{ enrollmentId: 'e1', status: 'CONFIRME' } as never],
    })!;
    expect(steps.map((s) => s.state)).toEqual(['done', 'done', 'done', 'done', 'current']);
  });

  it('une demande rejetée est à refaire', () => {
    const steps = progressSteps({ hasProfile: true, documents: ALL, enrollment: enrollment('REJETE'), payments: null })!;
    expect(steps[2].state).toBe('current');
    expect(steps[3].detail).toBe('information momentanément indisponible');
  });
});
