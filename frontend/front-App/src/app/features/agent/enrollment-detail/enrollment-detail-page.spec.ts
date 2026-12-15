import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { StudentDocument } from '../../../shared/domain/documents';
import { Enrollment, Student } from '../../../shared/domain/enrollments';
import { ConfirmData, Confirmation } from '../../../shared/ui/confirm-dialog/confirm-dialog';
import { EnrollmentDetailPage } from './enrollment-detail-page';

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

const STUDENT: Student = {
  id: 's1',
  userId: 'u1',
  matricule: 'ETU-2026-AB12C345',
  firstName: 'Amina',
  lastName: 'MANGA',
  fullName: 'Amina MANGA',
  email: 'amina.manga@univ.test',
};

const CNI: StudentDocument = {
  id: 'd1',
  docType: 'CNI',
  originalFilename: 'cni.pdf',
  mimeType: 'application/pdf',
  sizeBytes: 100_000,
  complianceStatus: 'EN_ATTENTE',
  uploadedAt: '2026-12-01T09:00:00Z',
};

/** Laisse passer la réponse précédente : les ressources qui en dépendent lancent alors leur requête. */
async function settle(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve));
  TestBed.tick();
}

describe('EnrollmentDetailPage', () => {
  let fixture: ComponentFixture<EnrollmentDetailPage>;
  let http: HttpTestingController;
  let root: HTMLElement;
  const reason = { value: 'Dossier non recevable' as string | undefined };
  const confirm = { answer: true, asked: [] as ConfirmData[] };

  async function open(enrollment: Enrollment) {
    TestBed.configureTestingModule({
      imports: [EnrollmentDetailPage],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        // La saisie du motif est remplacée par une réponse fixe.
        { provide: MatDialog, useValue: { open: () => ({ afterClosed: () => of(reason.value) }) } },
        {
          provide: Confirmation,
          useValue: {
            ask: async (data: ConfirmData) => {
              confirm.asked.push(data);
              return confirm.answer;
            },
          },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(EnrollmentDetailPage);
    fixture.componentRef.setInput('id', 'e1');
    root = fixture.nativeElement;
    TestBed.tick();
    http.expectOne('/api/enrollments/e1').flush(enrollment);
    http.expectOne('/api/enrollments/e1/history').flush([]);
    await settle();
    http.expectOne('/api/students/u1').flush(STUDENT);
    http.expectOne('/api/students/u1/documents').flush([CNI]);
    await fixture.whenStable();
  }

  afterEach(() => {
    http.verify();
    confirm.answer = true;
    confirm.asked = [];
  });

  it("point 11 : la validation est confirmée d'abord, en disant qui est prévenu ; annuler n'envoie rien", async () => {
    await open({ ...ENROLLMENT, status: 'EN_COURS_VERIFICATION' });
    confirm.answer = false;
    await fixture.componentInstance.decide('VALIDER');
    http.expectNone('/api/enrollments/e1/decide');
    expect(confirm.asked[0].message).toContain('Amina MANGA');
    expect(confirm.asked[0].notified).toContain('notification et un e-mail');
    expect(confirm.asked[0].definitive).toBe(true);
  });

  it("montre l'étudiant, ses 4 pièces et propose la prise en charge d'une demande SOUMIS", async () => {
    await open(ENROLLMENT);
    expect(root.querySelector('[data-testid="student-card"]')?.textContent).toContain(
      'Amina MANGA',
    );
    expect(root.querySelectorAll('[data-testid="review-document"]').length).toBe(4);
    expect(root.querySelector('[data-testid="take"]')).not.toBeNull();
    expect(root.querySelector('[data-testid="validate"]')).toBeNull();
  });

  it("signale un dossier révisé par l'étudiant", async () => {
    await open({ ...ENROLLMENT, resubmittedAt: '2026-12-05T09:00:00Z' });
    expect(root.querySelector('[data-testid="revised-notice"]')?.textContent).toContain(
      'Dossier révisé',
    );
  });

  it('prend en charge la demande puis affiche les boutons de décision', async () => {
    await open(ENROLLMENT);
    const take = fixture.componentInstance.take();
    const patch = http.expectOne('/api/enrollments/e1/take');
    expect(patch.request.method).toBe('PATCH');
    patch.flush({ ...ENROLLMENT, status: 'EN_COURS_VERIFICATION' });
    await take;
    TestBed.tick();
    http.expectOne('/api/enrollments/e1/history').flush([]);
    await fixture.whenStable();
    expect(root.querySelector('[data-testid="validate"]')).not.toBeNull();
  });

  it('rejette avec le motif saisi', async () => {
    await open({ ...ENROLLMENT, status: 'EN_COURS_VERIFICATION' });
    const decide = fixture.componentInstance.decide('REJETER');
    // Le motif arrive après la fermeture (asynchrone) de la boîte de dialogue.
    await new Promise((resolve) => setTimeout(resolve));
    const patch = http.expectOne('/api/enrollments/e1/decide');
    expect(patch.request.body).toEqual({ decision: 'REJETER', reason: 'Dossier non recevable' });
    patch.flush({ ...ENROLLMENT, status: 'REJETE', rejectionReason: 'Dossier non recevable' });
    await decide;
    TestBed.tick();
    http.expectOne('/api/enrollments/e1/history').flush([]);
    // Décision rendue : la page propose le dossier suivant de la file.
    const queue = http.expectOne((r) => r.url === '/api/enrollments');
    expect(queue.request.params.get('status')).toBe('SOUMIS');
    queue.flush({
      content: [{ ...ENROLLMENT, id: 'e2' }],
      page: { size: 2, number: 0, totalElements: 3, totalPages: 2 },
    });
    await fixture.whenStable();
    expect(root.querySelector('[data-testid="next-enrollment"]')?.getAttribute('href')).toBe(
      '/agent/inscriptions/e2',
    );
    expect(root.querySelector('[data-testid="queue-next"]')?.textContent).toContain(
      '3 demandes en attente',
    );
  });

  it("affiche le refus d'une validation (paiement non confirmé) et relit l'état de la demande", async () => {
    await open({ ...ENROLLMENT, status: 'EN_COURS_VERIFICATION' });
    const decide = fixture.componentInstance.decide('VALIDER');
    await settle(); // la confirmation (réponse « oui ») précède l'envoi
    http.expectOne('/api/enrollments/e1/decide').flush(
      {
        title: 'PAYMENT_NOT_CONFIRMED',
        status: 409,
        detail: "La validation est impossible tant que le paiement n'est pas CONFIRME.",
      },
      { status: 409, statusText: 'Conflict' },
    );
    await decide;
    TestBed.tick();
    http.expectOne('/api/enrollments/e1').flush({ ...ENROLLMENT, status: 'EN_COURS_VERIFICATION' });
    http.expectOne('/api/enrollments/e1/history').flush([]);
    await fixture.whenStable();
    expect(root.querySelector('[data-testid="decision-error"]')?.textContent).toContain('paiement');
  });

  it('marque une pièce conforme puis recharge les pièces', async () => {
    await open(ENROLLMENT);
    const review = fixture.componentInstance.review(CNI, 'CONFORME');
    const patch = http.expectOne('/api/students/documents/d1/review');
    expect(patch.request.body).toEqual({ status: 'CONFORME' });
    patch.flush({ ...CNI, complianceStatus: 'CONFORME' });
    await review;
    TestBed.tick();
    http.expectOne('/api/students/u1/documents').flush([{ ...CNI, complianceStatus: 'CONFORME' }]);
    http.expectOne('/api/enrollments/e1').flush({ ...ENROLLMENT, status: 'EN_COURS_VERIFICATION' });
    http.expectOne('/api/enrollments/e1/history').flush([]);
  });

  it("envoie un message libre à l'étudiant puis recharge l'historique", async () => {
    await open(ENROLLMENT);
    const send = root.querySelector<HTMLButtonElement>('[data-testid="message-send"]')!;
    expect(send.disabled).toBe(true);
    const text = root.querySelector<HTMLTextAreaElement>('[data-testid="message-text"]')!;
    text.value = '  Passez au bureau B12 avec votre diplôme.  ';
    text.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(send.disabled).toBe(false);

    const sending = fixture.componentInstance.sendMessage();
    const post = http.expectOne('/api/enrollments/e1/messages');
    expect(post.request.method).toBe('POST');
    expect(post.request.body).toEqual({ message: 'Passez au bureau B12 avec votre diplôme.' });
    post.flush({});
    await sending;
    TestBed.tick();
    http.expectOne('/api/enrollments/e1/history').flush([
      {
        id: 'h1',
        enrollmentId: 'e1',
        fromStatus: 'SOUMIS',
        toStatus: 'SOUMIS',
        comment: 'Passez au bureau B12 avec votre diplôme.',
        correlationId: 'c1',
        createdAt: '2026-12-12T10:00:00Z',
        kind: 'MESSAGE',
      },
    ]);
    await fixture.whenStable();
    expect(text.value).toBe('');
    expect(root.querySelector('[data-testid="history-message"]')?.textContent).toContain(
      'Message du service des inscriptions',
    );
    expect(root.querySelector('[data-testid="history-entry"]')?.textContent).toContain(
      'bureau B12',
    );
  });

  it('ne modifie rien si le motif de refus est abandonné', async () => {
    await open(ENROLLMENT);
    reason.value = undefined;
    try {
      await fixture.componentInstance.review(CNI, 'NON_CONFORME');
      http.expectNone('/api/students/documents/d1/review');
    } finally {
      reason.value = 'Dossier non recevable';
    }
  });
});
