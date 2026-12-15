import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';

import { Enrollment, Formation } from '../../../shared/domain/enrollments';
import { IdempotencyKeys, Payment } from '../../../shared/domain/payments';
import { POLL_INTERVAL_MS, PaymentsPage } from './payments-page';

const ENROLLMENT: Enrollment = {
  id: 'e1',
  studentUserId: 'u1',
  matricule: 'ETU-2026-AB12C345',
  formationId: 'f1',
  formationCode: 'M1-INFO',
  formationTitle: 'Master 1 Informatique',
  academicYear: '2026-2027',
  type: 'INSCRIPTION',
  status: 'SOUMIS',
  createdAt: '2026-12-03T08:00:00Z',
  updatedAt: '2026-12-03T08:00:00Z',
};

const FORMATION: Formation = {
  id: 'f1',
  code: 'M1-INFO',
  title: 'Master 1 Informatique',
  academicYear: '2026-2027',
  tuitionFee: 50000,
};

const PAYMENT: Payment = {
  id: 'p1',
  paymentRef: 'PAY-2026-00001',
  enrollmentId: 'e1',
  studentUserId: 'u1',
  amount: 50000,
  channel: 'MOBILE_MONEY',
  status: 'EN_ATTENTE',
  createdAt: '2026-12-10T08:00:00Z',
  updatedAt: '2026-12-10T08:00:00Z',
};

const page = <T>(content: T[]) => ({
  content,
  page: { size: 20, number: 0, totalElements: content.length, totalPages: 1 },
});

describe('PaymentsPage', () => {
  let fixture: ComponentFixture<PaymentsPage>;
  let http: HttpTestingController;
  let root: HTMLElement;

  beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [PaymentsPage],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(PaymentsPage);
    root = fixture.nativeElement;
  });

  afterEach(() => {
    vi.useRealTimers();
    http.verify();
  });

  async function load(payments: Payment[], enrollment: Enrollment | null = ENROLLMENT) {
    TestBed.tick();
    http
      .expectOne((r) => r.url === '/api/enrollments/my')
      .flush(page(enrollment ? [enrollment] : []));
    http.expectOne((r) => r.url === '/api/payments/my').flush(page(payments));
    http.expectOne('/api/formations').flush([FORMATION]);
    await fixture.whenStable();
    fixture.detectChanges();
  }

  /** Texte d'un élément, espaces insécables (séparateur des milliers) remplacés par des espaces. */
  function text(testId: string): string {
    return (root.querySelector(`[data-testid="${testId}"]`)?.textContent ?? '').replace(
      /[\u00a0\u202f]/g,
      ' ',
    );
  }

  const settle = () => new Promise((resolve) => setTimeout(resolve));

  function click(testId: string) {
    (root.querySelector(`[data-testid="${testId}"]`) as HTMLElement).click();
  }

  it('propose le paiement des frais de la formation, Mobile Money par défaut', async () => {
    await load([]);
    expect(text('fee-amount')).toContain('50 000 FCFA');
    expect(text('pay-button')).toContain('Payer 50 000 FCFA');
    expect(root.querySelector('[data-testid="channel-hint"]')?.textContent).toContain('téléphone');
  });

  it("paie avec une clé d'idempotence, puis suit le paiement jusqu'à sa confirmation", async () => {
    await load([]);
    vi.useFakeTimers();
    click('pay-button');
    const post = http.expectOne('/api/payments');
    expect(post.request.body).toEqual({
      enrollmentId: 'e1',
      amount: 50000,
      channel: 'MOBILE_MONEY',
    });
    const key = post.request.headers.get('Idempotency-Key');
    expect(key?.length).toBeGreaterThanOrEqual(8);
    post.flush(PAYMENT, { status: 201, statusText: 'Created' });
    await vi.advanceTimersByTimeAsync(0);
    http.expectOne((r) => r.url === '/api/payments/my').flush(page([PAYMENT]));
    await vi.advanceTimersByTimeAsync(0);
    fixture.detectChanges();
    expect(root.querySelector('[data-testid="payment-pending"]')?.textContent).toContain(
      'PAY-2026-00001',
    );
    // Clé libérée : un prochain paiement en utilisera une nouvelle.
    expect(sessionStorage.getItem('dap417.payment-key.e1')).toBeNull();

    await vi.advanceTimersByTimeAsync(POLL_INTERVAL_MS);
    http.expectOne('/api/payments/p1').flush(PAYMENT);
    await vi.advanceTimersByTimeAsync(POLL_INTERVAL_MS);
    http.expectOne('/api/payments/p1').flush({ ...PAYMENT, status: 'CONFIRME' });
    await vi.advanceTimersByTimeAsync(0);
    http
      .expectOne((r) => r.url === '/api/payments/my')
      .flush(page([{ ...PAYMENT, status: 'CONFIRME' }]));
    await vi.advanceTimersByTimeAsync(0);
    fixture.detectChanges();
    expect(root.querySelector('[data-testid="payment-confirmed"]')?.textContent).toContain(
      'Frais payés',
    );
    expect(root.querySelector('[data-testid="payment-announcement"]')?.textContent).toContain(
      'confirmé',
    );
  });

  it("garde la même clé après une panne, pour qu'un nouvel essai ne crée pas un second paiement", async () => {
    await load([]);
    click('pay-button');
    const first = http.expectOne('/api/payments');
    const key = first.request.headers.get('Idempotency-Key');
    first.flush(
      { title: 'PAYMENT_PROVIDER_UNAVAILABLE', status: 503, detail: "L'opérateur ne répond pas." },
      { status: 503, statusText: 'Service Unavailable' },
    );
    await settle();
    fixture.detectChanges();
    expect(root.querySelector('[data-testid="pay-error"]')?.textContent).toContain(
      "L'opérateur ne répond pas.",
    );

    click('pay-button');
    const second = http.expectOne('/api/payments');
    expect(second.request.headers.get('Idempotency-Key')).toBe(key);
    const confirmed = { ...PAYMENT, status: 'CONFIRME' as const };
    second.flush(confirmed);
    await settle();
    http.expectOne((r) => r.url === '/api/payments/my').flush(page([confirmed]));
    await fixture.whenStable();
  });

  it('montant refusé par le service : titre clair, « Que faire ? », écran remis à jour', async () => {
    await load([]);
    click('pay-button');
    http.expectOne('/api/payments').flush(
      {
        title: 'AMOUNT_MISMATCH',
        status: 422,
        detail: 'Le montant doit être exactement celui des frais : 60 000 FCFA.',
        correlationId: 'c-1',
        errors: [],
      },
      { status: 422, statusText: 'Unprocessable Entity' },
    );
    await settle();
    // La demande et les frais sont relus : le bouton proposera le nouveau montant.
    http.expectOne((r) => r.url === '/api/enrollments/my').flush(page([ENROLLMENT]));
    http.expectOne('/api/formations').flush([{ ...FORMATION, tuitionFee: 60000 }]);
    await settle();
    fixture.detectChanges();
    expect(text('pay-error')).toContain('Montant incorrect');
    expect(text('pay-error')).toContain('60 000 FCFA');
    expect(text('error-next-step')).toContain('Que faire ?');
    expect(text('pay-button')).toContain('Payer 60 000 FCFA');
  });

  it('espèces : donne la référence à présenter à la caisse, sans suivi automatique', async () => {
    await load([]);
    fixture.componentInstance['channel'].set('CASH');
    fixture.detectChanges();
    expect(root.querySelector('[data-testid="pay-button"]')?.textContent).toContain(
      'Obtenir ma référence',
    );
    click('pay-button');
    const cash = { ...PAYMENT, channel: 'CASH' as const };
    http.expectOne('/api/payments').flush(cash);
    await settle();
    http.expectOne((r) => r.url === '/api/payments/my').flush(page([cash]));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(root.querySelector('[data-testid="payment-pending"]')?.textContent).toContain('caisse');
    expect(fixture.componentInstance['polling']()).toBe(false);
    expect(root.querySelector('[data-testid="check-now"]')).not.toBeNull();
  });

  it('après un refus, explique que rien n’a été débité et propose de réessayer', async () => {
    await load([{ ...PAYMENT, status: 'ECHOUE' }]);
    expect(root.querySelector('[data-testid="payment-failed"]')?.textContent).toContain(
      'Aucun montant',
    );
    expect(root.querySelector('[data-testid="pay-button"]')).not.toBeNull();
  });

  it('frais déjà payés : plus de formulaire', async () => {
    await load([{ ...PAYMENT, status: 'CONFIRME' }]);
    expect(root.querySelector('[data-testid="payment-confirmed"]')).not.toBeNull();
    expect(root.querySelector('[data-testid="pay-form"]')).toBeNull();
    expect(root.textContent).toContain('Historique des paiements');
  });

  it("sans demande d'inscription : invite à la faire d'abord", async () => {
    await load([], null);
    expect(root.textContent).toContain("Aucune demande d'inscription");
  });

  it('formation close (montant inconnu) : oriente vers la caisse avec le matricule', async () => {
    TestBed.tick();
    http.expectOne((r) => r.url === '/api/enrollments/my').flush(page([ENROLLMENT]));
    http.expectOne((r) => r.url === '/api/payments/my').flush(page([]));
    http.expectOne('/api/formations').flush([]);
    await fixture.whenStable();
    fixture.detectChanges();
    expect(root.querySelector('[data-testid="fee-unknown"]')?.textContent).toContain(
      'ETU-2026-AB12C345',
    );
  });
});

describe('IdempotencyKeys', () => {
  it('garde la clé jusqu’à ce que la tentative soit terminée', () => {
    sessionStorage.clear();
    let n = 0;
    const keys = new IdempotencyKeys(sessionStorage, () => `key-${++n}-abcdef`);
    expect(keys.current('e1')).toBe('key-1-abcdef');
    expect(keys.current('e1')).toBe('key-1-abcdef');
    expect(keys.current('e2')).toBe('key-2-abcdef');
    keys.clear('e1');
    expect(keys.current('e1')).toBe('key-3-abcdef');
  });
});
