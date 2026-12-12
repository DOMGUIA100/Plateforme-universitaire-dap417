import { Enrollment, Payment, nextAction } from './next-action';

const enrollment = (status: Enrollment['status']): Enrollment =>
  ({ id: 'e1', status }) as Enrollment;
const payment = (status: Payment['status'], enrollmentId = 'e1'): Payment =>
  ({ id: 'p1', enrollmentId, status }) as Payment;

describe('nextAction', () => {
  it("propose de faire une demande quand il n'y en a aucune", () => {
    expect(nextAction(null, []).link).toBe('/etudiant/inscription');
  });

  it('propose de compléter les pièces si le dossier est incomplet', () => {
    expect(nextAction(enrollment('INCOMPLET'), []).link).toBe('/etudiant/dossier');
  });

  it("propose de payer tant qu'aucun paiement confirmé n'est rattaché à la demande", () => {
    expect(nextAction(enrollment('SOUMIS'), []).link).toBe('/etudiant/paiements');
    expect(nextAction(enrollment('SOUMIS'), [payment('ECHOUE')]).link).toBe('/etudiant/paiements');
    expect(nextAction(enrollment('SOUMIS'), [payment('CONFIRME', 'autre')]).link).toBe(
      '/etudiant/paiements',
    );
  });

  it('propose de suivre le dossier une fois le paiement confirmé', () => {
    expect(nextAction(enrollment('EN_COURS_VERIFICATION'), [payment('CONFIRME')]).link).toBe(
      '/etudiant/dossier',
    );
  });

  it("ne pousse pas à payer si les paiements n'ont pas pu être chargés", () => {
    expect(nextAction(enrollment('SOUMIS'), null).link).toBe('/etudiant/dossier');
  });

  it('oriente vers les résultats ou le motif selon la décision', () => {
    expect(nextAction(enrollment('VALIDE'), []).link).toBe('/etudiant/attestation');
    expect(nextAction(enrollment('REJETE'), []).label).toContain('motif');
  });
});
