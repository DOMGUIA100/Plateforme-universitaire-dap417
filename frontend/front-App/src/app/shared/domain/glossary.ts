/** Point 15 : les mots du métier, expliqués simplement (lexique de l'aide et infobulles). */
export const GLOSSARY = {
  UE: {
    term: 'UE (unité d’enseignement)',
    text: 'Une matière ou un groupe de matières, avec son code (ex. : INF411) et ses crédits.',
  },
  CREDITS: {
    term: 'Crédits',
    text: 'Le poids d’une UE dans le semestre. Une UE est acquise avec une note d’au moins 10/20 : ses crédits le sont alors aussi.',
  },
  MOYENNE: {
    term: 'Moyenne pondérée',
    text: 'Moyenne des notes où chaque UE compte selon ses crédits : une UE de 6 crédits pèse deux fois plus qu’une UE de 3.',
  },
  MATRICULE: {
    term: 'Matricule',
    text: 'Votre identifiant d’étudiant (ex. : ETU-2026-AB12C345), créé avec votre profil. Rappelez-le dans tout échange avec l’université.',
  },
  ANNEE: {
    term: 'Année universitaire',
    text: 'Elle court sur deux années civiles et s’écrit ainsi : 2026-2027.',
  },
  SEMESTRE: {
    term: 'Semestre',
    text: 'Une moitié de l’année universitaire : S1 puis S2. Les notes sont publiées par semestre.',
  },
  ATTESTATION: {
    term: 'Attestation d’inscription',
    text: 'Le document qui prouve votre inscription, disponible dès que celle-ci est validée.',
  },
} as const;

export type GlossaryKey = keyof typeof GLOSSARY;

export const GLOSSARY_ORDER: readonly GlossaryKey[] = [
  'MATRICULE',
  'ANNEE',
  'SEMESTRE',
  'UE',
  'CREDITS',
  'MOYENNE',
  'ATTESTATION',
];
