import type { Schemas } from '../../../core/api/api-models';

export type Enrollment = Schemas['Enrollment'];
export type Payment = Schemas['Payment'];

export interface NextAction {
  label: string;
  link: string;
  icon: string;
}

/**
 * Prochaine action à proposer à l'étudiant, d'après sa demande la plus récente
 * et ses paiements (`null` si les paiements n'ont pas pu être chargés).
 */
export function nextAction(enrollment: Enrollment | null, payments: Payment[] | null): NextAction {
  if (enrollment === null) {
    return { label: "Faire une demande d'inscription", link: '/etudiant/inscription', icon: 'how_to_reg' };
  }
  switch (enrollment.status) {
    case 'INCOMPLET':
      return { label: 'Corriger mon dossier', link: '/etudiant/dossier', icon: 'upload_file' };
    case 'REJETE':
      return { label: 'Voir le motif du rejet', link: '/etudiant/dossier', icon: 'info' };
    case 'VALIDE':
      return { label: "Imprimer mon attestation d'inscription", link: '/etudiant/attestation', icon: 'print' };
    default: {
      const paid = payments?.some(
        (payment) => payment.enrollmentId === enrollment.id && payment.status === 'CONFIRME',
      );
      if (payments !== null && !paid) {
        return { label: "Payer les frais d'inscription", link: '/etudiant/paiements', icon: 'payments' };
      }
      return { label: 'Suivre mon dossier', link: '/etudiant/dossier', icon: 'timeline' };
    }
  }
}
