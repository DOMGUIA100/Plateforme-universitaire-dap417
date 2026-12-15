import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { of } from 'rxjs';
import { vi } from 'vitest';

import { Payment } from '../../../shared/domain/payments';
import { AgentPaymentsPage } from './agent-payments-page';

const PAYMENT: Payment = {
  id: 'p1',
  paymentRef: 'PAY-2026-00007',
  enrollmentId: 'e1',
  studentUserId: 'u1',
  amount: 75000,
  channel: 'CASH',
  status: 'EN_ATTENTE',
  createdAt: '2026-12-10T08:00:00Z',
  updatedAt: '2026-12-10T08:00:00Z',
};

const page = (content: Payment[]) => ({
  content,
  page: { size: 20, number: 0, totalElements: content.length, totalPages: 1 },
});

describe('AgentPaymentsPage', () => {
  let fixture: ComponentFixture<AgentPaymentsPage>;
  let http: HttpTestingController;
  let root: HTMLElement;
  const dialogResult = vi.fn();

  beforeEach(async () => {
    dialogResult.mockReset();
    TestBed.configureTestingModule({
      imports: [AgentPaymentsPage],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: MatDialog,
          useValue: { open: () => ({ afterClosed: () => of(dialogResult()) }) },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AgentPaymentsPage);
    root = fixture.nativeElement;
    TestBed.tick();
    const first = http.expectOne((r) => r.url === '/api/payments');
    // Par défaut : ce qui demande une action.
    expect(first.request.params.get('status')).toBe('EN_ATTENTE');
    first.flush(
      page([PAYMENT, { ...PAYMENT, id: 'p2', paymentRef: 'PAY-2026-00008', status: 'CONFIRME' }]),
    );
    await fixture.whenStable();
    fixture.detectChanges();
  });

  afterEach(() => http.verify());

  it('liste les paiements ; seul un paiement en attente peut être confirmé', () => {
    expect(root.textContent).toContain('PAY-2026-00007');
    expect(root.textContent).toContain('Espèces à la caisse');
    expect(root.querySelectorAll('[data-testid="confirm-offline"]').length).toBe(1);
  });

  it('filtre par statut en repartant de la première page', async () => {
    fixture.componentInstance['pageIndex'].set(3);
    fixture.componentInstance['onStatus'](null);
    TestBed.tick();
    const request = http.expectOne((r) => r.url === '/api/payments');
    expect(request.request.params.has('status')).toBe(false);
    expect(request.request.params.get('page')).toBe('0');
    request.flush(page([]));
    await fixture.whenStable();
  });

  it('confirme la réception avec le commentaire saisi, puis recharge la liste', async () => {
    dialogResult.mockReturnValue({ comment: 'Reçu n° 412' });
    const done = fixture.componentInstance.confirm(PAYMENT);
    await Promise.resolve();
    const patch = http.expectOne('/api/payments/p1/offline-confirmation');
    expect(patch.request.method).toBe('PATCH');
    expect(patch.request.body).toEqual({ comment: 'Reçu n° 412' });
    patch.flush({ ...PAYMENT, status: 'CONFIRME' });
    await done;
    TestBed.tick();
    http.expectOne((r) => r.url === '/api/payments').flush(page([]));
    await fixture.whenStable();
  });

  it("n'envoie rien si l'agent annule", async () => {
    dialogResult.mockReturnValue(undefined);
    await fixture.componentInstance.confirm(PAYMENT);
    http.expectNone('/api/payments/p1/offline-confirmation');
  });
});
