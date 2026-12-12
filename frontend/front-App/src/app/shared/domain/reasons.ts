import type { DocumentType } from './documents';

/** Motif type : un libellé court pour l'agent, une phrase claire et actionnable pour l'étudiant. */
export interface ReasonPreset {
  label: string;
  text: string;
}

const COMMON_DOCUMENT_REASONS: readonly ReasonPreset[] = [
  {
    label: 'Illisible ou flou',
    text: 'Document illisible ou flou. Scannez-le ou photographiez-le à plat, en pleine lumière, sans reflet ni partie coupée.',
  },
  {
    label: 'Mauvais document',
    text: 'Ce fichier ne correspond pas à la pièce demandée. Déposez le bon document.',
  },
  {
    label: 'Incomplet',
    text: 'Document incomplet (page ou face manquante). Déposez toutes les pages, recto et verso, dans un seul fichier PDF.',
  },
  {
    label: 'Nom différent',
    text: "Le nom sur le document ne correspond pas à celui de votre profil. Déposez un document à votre nom ou contactez le service des inscriptions.",
  },
];

const SPECIFIC_DOCUMENT_REASONS: Partial<Record<DocumentType, readonly ReasonPreset[]>> = {
  CNI: [
    {
      label: 'Expirée',
      text: "Carte nationale d'identité expirée. Déposez une pièce d'identité en cours de validité (ou le récépissé de renouvellement).",
    },
  ],
  PHOTO: [
    {
      label: 'Photo non conforme',
      text: 'Photo non conforme : fond clair et uni, visage de face, entier et dégagé, sans lunettes de soleil ni couvre-chef.',
    },
  ],
  RELEVE_NOTES: [
    {
      label: 'Non certifié',
      text: "Relevé de notes non certifié. Déposez un relevé portant le cachet et la signature de l'établissement.",
    },
  ],
};

/** Motifs proposés à l'agent qui refuse une pièce (les plus fréquents d'abord). */
export function documentRefusalReasons(type: DocumentType): readonly ReasonPreset[] {
  return [...(SPECIFIC_DOCUMENT_REASONS[type] ?? []), ...COMMON_DOCUMENT_REASONS];
}

/** Motifs proposés à l'agent qui rejette une demande d'inscription. */
export const ENROLLMENT_REJECTION_REASONS: readonly ReasonPreset[] = [
  {
    label: 'Diplôme non admis',
    text: "Votre diplôme ne permet pas l'accès à cette formation. Rapprochez-vous du service des inscriptions pour connaître les formations ouvertes à votre profil.",
  },
  {
    label: 'Capacité atteinte',
    text: "La capacité d'accueil de cette formation est atteinte pour cette année universitaire.",
  },
  {
    label: 'Pièces non authentiques',
    text: 'Une ou plusieurs pièces ne sont pas authentiques. Présentez les originaux au service des inscriptions.',
  },
];
