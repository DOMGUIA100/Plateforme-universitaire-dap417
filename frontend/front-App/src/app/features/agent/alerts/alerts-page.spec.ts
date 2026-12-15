import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { FinancialAlert } from '../../../shared/domain/payments';
import { AlertsPage } from './alerts-page';

const ALERT: FinancialAlert = {
  id: 'a1',
  type: 'REJECTED_AFTER_PAYMENT',
  paymentId: 'p1',
  paymentRef: 'PAY-2026-00412',
  enrollmentId: 'e1',
  amount: 50000,
  message: 'Dossier rejeté alors que le paiement PAY-2026-00412 est confirmé.',
  resolved: false,
  createdAt: '2026-12-10T08:00:00Z',
};

const page = (content: FinancialAlert[]) => ({
  content,
  page: { size: 20, number: 0, totalElements: content.length, totalPages: 1 },
});

describe('AlertsPage', () => {
  let fixture: ComponentFixture<AlertsPage>;
  let http: HttpTestingController;
  let root: HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [AlertsPage],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AlertsPage);
    root = fixture.nativeElement;
  });

  afterEach(() => http.verify());

  it('affiche les alertes à traiter avec la marche à suivre', async () => {
    TestBed.tick();
    const request = http.expectOne((r) => r.url === '/api/payments/alerts');
    expect(request.request.params.get('resolved')).toBe('false');
    request.flush(page([ALERT]));
    await fixture.whenStable();
    fixture.detectChanges();
    const card = root.querySelector('[data-testid="financial-alert"]');
    expect(card?.textContent).toContain('Dossier rejeté après paiement');
    expect(card?.textContent).toContain('PAY-2026-00412');
    expect(card?.textContent?.replace(/[  ]/g, ' ')).toContain('50 000 FCFA');
    expect(card?.textContent).toContain('Remboursement à traiter');
  });

  it('aucune alerte : message rassurant ; « Traitées » interroge resolved=true', async () => {
    TestBed.tick();
    http.expectOne((r) => r.url === '/api/payments/alerts').flush(page([]));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(root.textContent).toContain('Aucune alerte à traiter');

    fixture.componentInstance['onResolved'](true);
    TestBed.tick();
    const request = http.expectOne((r) => r.url === '/api/payments/alerts');
    expect(request.request.params.get('resolved')).toBe('true');
    request.flush(page([{ ...ALERT, resolved: true }]));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(root.textContent).not.toContain('Remboursement à traiter');
  });
});
