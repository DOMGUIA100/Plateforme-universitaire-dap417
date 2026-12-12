import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { CertificatePage } from './certificate-page';

const page = (status: string) => ({
  content: [
    {
      id: 'e1',
      status,
      academicYear: '2026-2027',
      formationTitle: 'Master 1 Informatique',
      formationCode: 'M1-INFO',
      type: 'INSCRIPTION',
      decidedAt: '2026-12-05T11:00:00Z',
      updatedAt: '2026-12-05T11:00:00Z',
      paymentRef: 'PAY-2026-00412',
    },
  ],
  page: { size: 1, number: 0, totalElements: 1, totalPages: 1 },
});

describe('CertificatePage', () => {
  async function open(status: string) {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(CertificatePage);
    TestBed.tick();
    http.expectOne((r) => r.url === '/api/enrollments/my').flush(page(status));
    http.expectOne('/api/students/me').flush({ fullName: 'Amina MANGA', matricule: 'ETU-2026-AB12C345', birthDate: null });
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  it('édite l’attestation d’une inscription validée, prête à imprimer', async () => {
    const root = await open('VALIDE');
    const certificate = root.querySelector('[data-testid="certificate"]')!;
    expect(certificate.textContent).toContain('Amina MANGA');
    expect(certificate.textContent).toContain('ETU-2026-AB12C345');
    expect(certificate.textContent).toContain('Master 1 Informatique');
    expect(certificate.textContent).toContain('e1');
    const print = vi.spyOn(window, 'print').mockImplementation(() => undefined);
    root.querySelector<HTMLButtonElement>('[data-testid="print-certificate"]')!.click();
    expect(print).toHaveBeenCalled();
  });

  it('explique que l’attestation attend la validation', async () => {
    const root = await open('EN_COURS_VERIFICATION');
    expect(root.querySelector('[data-testid="certificate"]')).toBeNull();
    expect(root.querySelector('[data-testid="certificate-unavailable"]')?.textContent).toContain('dès que votre inscription est validée');
  });
});
