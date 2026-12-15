import { Schemas } from '../../core/api/api-models';

export type Payment = Schemas['Payment'];
export type PaymentStatus = Schemas['PaymentStatus'];
export type PaymentChannel = Schemas['PaymentChannel'];
export type FinancialAlert = Schemas['FinancialAlert'];

export const PAYMENT_STATUSES: readonly PaymentStatus[] = [
  'EN_ATTENTE',
  'CONFIRME',
  'ECHOUE',
  'ANNULE',
];

export interface ChannelInfo {
  label: string;
  icon: string;
  /** Ce que l'étudiant doit faire après avoir choisi ce moyen. */
  hint: string;
  /** Paiement en ligne : l'opérateur répond en quelques secondes. Sinon, un agent confirme à la caisse. */
  online: boolean;
}

export const CHANNELS: Record<PaymentChannel, ChannelInfo> = {
  MOBILE_MONEY: {
    label: 'Mobile Money',
    icon: 'phone_android',
    hint: 'Validez le paiement sur votre téléphone : la confirmation arrive en quelques secondes.',
    online: true,
  },
  CARD: {
    label: 'Carte bancaire',
    icon: 'credit_card',
    hint: 'Paiement par carte : la confirmation arrive en quelques secondes.',
    online: true,
  },
  CASH: {
    label: 'Espèces à la caisse',
    icon: 'payments',
    hint: "Présentez-vous à la caisse de l'université avec la référence du paiement : l'agent financier le confirmera.",
    online: false,
  },
  TRANSFER: {
    label: 'Virement bancaire',
    icon: 'account_balance',
    hint: "Indiquez la référence du paiement dans le libellé du virement : l'agent financier le confirmera à réception.",
    online: false,
  },
};

export const CHANNEL_ORDER: readonly PaymentChannel[] = [
  'MOBILE_MONEY',
  'CARD',
  'CASH',
  'TRANSFER',
];

/** Montant entier en francs CFA, avec espace insécable des milliers : « 50 000 FCFA ». */
export function formatXaf(amount: number): string {
  return `${new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(amount)} FCFA`;
}

/**
 * Clé d'idempotence (en-tête Idempotency-Key) d'une tentative de paiement : conservée tant que la tentative
 * n'a pas reçu de réponse claire, pour qu'un nouvel envoi après une coupure ne crée jamais un second paiement.
 */
export class IdempotencyKeys {
  constructor(
    private readonly storage: Storage = sessionStorage,
    private readonly generate: () => string = () => crypto.randomUUID(),
  ) {}

  private name(enrollmentId: string): string {
    return `dap417.payment-key.${enrollmentId}`;
  }

  /** Clé de la tentative en cours pour cette demande, créée au premier appel. */
  current(enrollmentId: string): string {
    const name = this.name(enrollmentId);
    let key: string | null = null;
    try {
      key = this.storage.getItem(name);
    } catch {
      key = null;
    }
    if (!key) {
      key = this.generate();
      try {
        this.storage.setItem(name, key);
      } catch {
        // Stockage indisponible (navigation privée) : la clé ne vaut que pour cette page.
      }
    }
    return key;
  }

  /** Tentative terminée (réponse reçue) : le prochain paiement utilisera une nouvelle clé. */
  clear(enrollmentId: string): void {
    try {
      this.storage.removeItem(this.name(enrollmentId));
    } catch {
      // Rien à faire.
    }
  }
}
