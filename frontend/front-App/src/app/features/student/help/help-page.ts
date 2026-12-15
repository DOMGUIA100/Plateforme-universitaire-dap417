import { Component } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';

import {
  DOCUMENT_LABELS,
  DOCUMENT_TYPES,
  DocumentType,
  UPLOAD_TIPS,
} from '../../../shared/domain/documents';
import { GLOSSARY, GLOSSARY_ORDER } from '../../../shared/domain/glossary';
import { ENROLLMENT_STATUSES } from '../../../shared/domain/enrollments';
import {
  REVIEW_DELAY,
  timelineFor,
} from '../../../shared/ui/enrollment-timeline/enrollment-timeline';
import { StatusBadge } from '../../../shared/ui/status-badge/status-badge';

/** Coordonnées affichées aux étudiants : à adapter par l'administration de l'université. */
export const SUPPORT_CONTACT = {
  service: 'Service des inscriptions (scolarité)',
  email: 'inscriptions@univ.test',
  hours: 'du lundi au vendredi, aux heures d’ouverture des bureaux',
};

/** Ce que chaque pièce doit montrer pour être acceptée du premier coup. */
const DOCUMENT_HINTS: Record<DocumentType, string> = {
  CNI: 'Recto et verso dans un seul fichier, en cours de validité (ou récépissé de renouvellement).',
  BACCALAUREAT: 'Diplôme ou attestation de réussite, document entier et lisible.',
  RELEVE_NOTES: 'Relevé portant le cachet et la signature de l’établissement.',
  PHOTO:
    'Fond clair et uni, visage de face, entier et dégagé, sans lunettes de soleil ni couvre-chef.',
};

const STEPS: readonly { title: string; text: string; link: string }[] = [
  {
    title: 'Créer mon profil',
    text: 'Un matricule vous est attribué automatiquement.',
    link: '/etudiant/profil',
  },
  {
    title: 'Déposer mes 4 pièces',
    text: 'Elles sont vérifiées par un agent.',
    link: '/etudiant/pieces',
  },
  {
    title: 'Faire ma demande',
    text: 'Choisissez votre formation et vérifiez le récapitulatif.',
    link: '/etudiant/inscription',
  },
  {
    title: 'Payer les frais',
    text: 'Le paiement doit être confirmé avant la validation.',
    link: '/etudiant/paiements',
  },
  {
    title: 'Suivre mon dossier',
    text: 'Vous êtes prévenu à chaque étape par une notification.',
    link: '/etudiant/dossier',
  },
];

const FAQ: readonly { question: string; answer: string }[] = [
  {
    question: 'Une pièce a été refusée : que faire ?',
    answer:
      'Ouvrez « Mon dossier » : le motif du refus y est indiqué. Déposez un nouveau fichier qui corrige exactement ce qui est demandé, puis soumettez à nouveau votre dossier.',
  },
  {
    question: 'Mon dossier est « Incomplet » alors que j’ai tout déposé.',
    answer:
      'Une pièce déposée reste « En attente » jusqu’à sa vérification. Si une pièce a été refusée, remplacez-la depuis « Mon dossier ». En cas de doute, contactez le service avec votre matricule.',
  },
  {
    question: 'Combien de temps dure la vérification ?',
    answer: `En général ${REVIEW_DELAY} après la soumission. Vous recevez une notification dès qu’une décision est prise.`,
  },
  {
    question: 'Puis-je faire deux demandes la même année ?',
    answer:
      'Non : une seule demande est possible par année universitaire. Après un rejet, une nouvelle demande est possible.',
  },
  {
    question: 'Ma demande a été rejetée.',
    answer:
      'Le motif est affiché dans « Mon dossier ». Si vous aviez déjà payé, le service financier est prévenu automatiquement pour le remboursement.',
  },
];

/** Aide de l'étudiant (contenu statique) : étapes, pièces exigées, statuts, questions fréquentes, contact. */
@Component({
  selector: 'app-help-page',
  imports: [MatButtonModule, MatIconModule, RouterLink, StatusBadge],
  templateUrl: './help-page.html',
  styleUrls: ['../../../shared/ui/page.scss', './help-page.scss'],
})
export class HelpPage {
  protected readonly steps = STEPS;
  protected readonly documents = DOCUMENT_TYPES.map((type) => ({
    label: DOCUMENT_LABELS[type],
    hint: DOCUMENT_HINTS[type],
  }));
  protected readonly tips = UPLOAD_TIPS.slice(1);
  protected readonly statuses = ENROLLMENT_STATUSES.map((status) => ({
    status,
    text: timelineFor(status).summary,
  }));
  protected readonly glossary = GLOSSARY_ORDER.map((key) => GLOSSARY[key]);
  protected readonly faq = FAQ;
  protected readonly contact = SUPPORT_CONTACT;
}
