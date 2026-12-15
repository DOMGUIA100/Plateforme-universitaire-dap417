/**
 * Vocabulaire unique des erreurs (amélioration : erreurs explicites). Pour chaque code stable du contrat
 * (`Problem.title`) : un titre en langage simple et « Que faire ? », la prochaine action concrète.
 * Le message détaillé reste celui du service (il dit « pourquoi ») ; ce guide dit « quoi faire maintenant ».
 */
export interface ErrorGuide {
  title: string;
  action: string;
}

const FIX_FIELDS: ErrorGuide = {
  title: 'Informations à corriger',
  action: 'Corrigez les champs signalés en rouge, puis renvoyez le formulaire.',
};
const RELOAD_STATE: ErrorGuide = {
  title: 'Action plus possible',
  action:
    "Rechargez la page pour voir l'état actuel avant de recommencer : quelqu'un a peut-être déjà agi.",
};
const UNAVAILABLE: ErrorGuide = {
  title: 'Service indisponible',
  action:
    'Réessayez dans quelques minutes. Si cela dure, transmettez la référence ci-dessous au support.',
};
const FILE_REFUSED: ErrorGuide = {
  title: 'Fichier refusé',
  action: 'Envoyez un fichier PDF, JPEG ou PNG lisible (scan ou photo nette).',
};
const FILE_TOO_LARGE: ErrorGuide = {
  title: 'Fichier trop volumineux',
  action: 'Réduisez le fichier sous 5 Mo : photo moins précise ou PDF compressé.',
};
const ACCESS: ErrorGuide = {
  title: 'Accès refusé',
  action:
    "Si votre fonction l'exige, demandez l'accès à l'administrateur de la plateforme (service informatique).",
};

export const ERROR_GUIDE: Readonly<Record<string, ErrorGuide>> = {
  // Saisie
  VALIDATION_ERROR: FIX_FIELDS,
  INVALID_REQUEST: FIX_FIELDS,
  BAD_REQUEST: FIX_FIELDS,
  MALFORMED_JSON: FIX_FIELDS,
  INVALID_PARAMETER: FIX_FIELDS,
  // Compte
  BAD_CREDENTIALS: {
    title: 'Identifiants incorrects',
    action:
      "Vérifiez l'adresse e-mail et le mot de passe (majuscules comprises). Oublié ? Utilisez « Mot de passe oublié ».",
  },
  EMAIL_ALREADY_USED: {
    title: 'Adresse déjà utilisée',
    action: 'Connectez-vous avec cette adresse, ou utilisez « Mot de passe oublié ».',
  },
  INVALID_RESET_TOKEN: {
    title: 'Lien expiré ou déjà utilisé',
    action: 'Demandez un nouveau lien depuis « Mot de passe oublié » : il est valable 30 minutes.',
  },
  UNAUTHORIZED: {
    title: 'Session expirée',
    action: 'Reconnectez-vous : vous reviendrez sur cette page.',
  },
  FORBIDDEN: ACCESS,
  INTERNAL_ACCESS_DENIED: ACCESS,
  CANNOT_CHANGE_OWN_ROLE: {
    title: 'Action interdite sur votre propre compte',
    action: 'Demandez à un autre administrateur de modifier votre rôle.',
  },
  USER_NOT_FOUND: { title: 'Compte introuvable', action: 'Rechargez la liste des comptes.' },
  TOO_MANY_REQUESTS: {
    title: 'Trop de tentatives',
    action: 'Patientez : le bouton se réactive tout seul à la fin du décompte.',
  },
  // Dossier étudiant
  PROFILE_EXISTS: {
    title: 'Profil déjà créé',
    action:
      'Rechargez la page : votre profil s’affichera et vous pourrez modifier vos coordonnées.',
  },
  PROFILE_ALREADY_EXISTS: {
    title: 'Profil déjà créé',
    action:
      'Rechargez la page : votre profil s’affichera et vous pourrez modifier vos coordonnées.',
  },
  STUDENT_PROFILE_REQUIRED: {
    title: "Profil à créer d'abord",
    action: 'Ouvrez « Mon profil », enregistrez vos informations, puis revenez ici.',
  },
  ACTIVE_ENROLLMENT_EXISTS: {
    title: 'Demande déjà en cours',
    action: 'Suivez votre demande dans « Mon dossier » : une seule demande à la fois est possible.',
  },
  INCOMPLETE_DOSSIER: {
    title: 'Dossier incomplet',
    action: 'Déposez les pièces manquantes ou refusées dans « Mes pièces », puis renvoyez.',
  },
  ENROLLMENT_INCOMPLETE: {
    title: 'Dossier incomplet',
    action: 'Déposez les pièces manquantes ou refusées dans « Mes pièces », puis renvoyez.',
  },
  ENROLLMENT_IN_REVIEW: {
    title: "Dossier en cours d'examen",
    action: "Attendez la décision de l'agent : vous serez prévenu par une notification.",
  },
  NO_MESSAGE_TO_REPLY: {
    title: 'Aucun message auquel répondre',
    action: 'Vous pourrez répondre dès que le service des inscriptions vous aura écrit.',
  },
  INVALID_TRANSITION: RELOAD_STATE,
  INVALID_STATE: RELOAD_STATE,
  STATE_CONFLICT: RELOAD_STATE,
  FINAL_STATE: {
    title: 'Dossier clos',
    action: 'Ce dossier est validé ou rejeté : plus aucune modification n’est possible.',
  },
  DATA_CONFLICT: RELOAD_STATE,
  REJECTION_REASON_REQUIRED: {
    title: 'Motif obligatoire',
    action: "Indiquez le motif : l'étudiant le lira pour savoir quoi corriger.",
  },
  REASON_REQUIRED: {
    title: 'Motif obligatoire',
    action: "Indiquez le motif : l'étudiant le lira pour savoir quoi corriger.",
  },
  // Paiements
  PAYMENT_NOT_CONFIRMED: {
    title: 'Paiement non confirmé',
    action:
      "Attendez que le paiement soit confirmé (opérateur ou caisse) avant de valider ; l'agent financier peut confirmer un paiement en espèces.",
  },
  ALREADY_PAID: {
    title: 'Frais déjà payés',
    action: 'Rien à faire : le paiement confirmé figure dans la liste de vos paiements.',
  },
  PAYMENT_IN_PROGRESS: {
    title: 'Paiement déjà en cours',
    action:
      "Attendez la réponse de l'opérateur (quelques secondes), ou présentez la référence à la caisse pour un paiement en espèces.",
  },
  AMOUNT_MISMATCH: {
    title: 'Montant incorrect',
    action:
      'Utilisez le bouton « Payer » de cette page : il propose toujours le montant exact des frais.',
  },
  ENROLLMENT_CLOSED: {
    title: 'Aucun paiement attendu',
    action: 'Consultez « Mon dossier » pour connaître la décision prise sur votre demande.',
  },
  ENROLLMENT_NOT_FOUND: {
    title: 'Demande introuvable',
    action:
      'Rechargez la page ; si le problème persiste, créez votre demande depuis « Inscription ».',
  },
  PAYMENT_PROVIDER_UNAVAILABLE: {
    title: 'Opérateur de paiement indisponible',
    action: 'Réessayez dans quelques minutes, ou payez à la caisse en choisissant « Espèces ».',
  },
  // Résultats
  UNKNOWN_STUDENT: {
    title: 'Étudiant introuvable',
    action:
      "Recherchez l'étudiant par matricule ou par nom plutôt que de recopier son identifiant.",
  },
  RESULT_ALREADY_PUBLISHED: {
    title: 'Note déjà publiée',
    action:
      'Une note publiée ne se modifie plus : signalez la rectification au responsable pédagogique.',
  },
  INVALID_CSV: {
    title: 'Fichier de notes à corriger',
    action:
      'Téléchargez le modèle CSV, recopiez-y vos notes en gardant la première ligne, puis réimportez.',
  },
  // Fichiers
  FILE_TOO_LARGE,
  PAYLOAD_TOO_LARGE: FILE_TOO_LARGE,
  UNSUPPORTED_FILE_TYPE: FILE_REFUSED,
  UNSUPPORTED_MEDIA_TYPE: FILE_REFUSED,
  INVALID_FILE_CONTENT: FILE_REFUSED,
  EMPTY_FILE: {
    title: 'Fichier vide',
    action: 'Choisissez à nouveau le fichier : celui-ci ne contient rien.',
  },
  // Pannes
  DEPENDENCY_UNAVAILABLE: UNAVAILABLE,
  SERVICE_UNAVAILABLE: UNAVAILABLE,
};

/** Action par défaut selon le statut HTTP, quand le code n'est pas connu. */
export const STATUS_ACTIONS: Readonly<Record<number, string>> = {
  0: 'Vérifiez votre connexion internet (Wi-Fi ou données mobiles), puis réessayez.',
  401: 'Reconnectez-vous : vous reviendrez sur cette page.',
  403: ACCESS.action,
  404: "Rechargez la page : l'élément a peut-être été supprimé ou déplacé.",
  409: RELOAD_STATE.action,
  413: FILE_TOO_LARGE.action,
  415: FILE_REFUSED.action,
  422: FIX_FIELDS.action,
  429: 'Patientez : le bouton se réactive tout seul à la fin du décompte.',
  503: UNAVAILABLE.action,
  504: 'Réessayez dans un instant : rien n’a été enregistré.',
};

export const SERVER_ACTION =
  'Réessayez dans quelques instants. Si cela se reproduit, transmettez la référence ci-dessous au support.';

/** Le message du service dit-il déjà quoi faire ? On évite alors de répéter un conseil générique. */
export function alreadyGuides(message: string): boolean {
  return /\b(réessayez|rechargez|contactez|vérifiez|patientez|attendez|consultez|choisissez|corrigez|ajoutez|déposez|reconnectez|utilisez|ouvrez)\b/i.test(
    message,
  );
}
