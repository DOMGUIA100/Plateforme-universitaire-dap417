import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { testSession } from '../../../core/auth/test-session';
import { SessionService } from '../../../core/auth/session.service';
import { StudentDocument } from '../../../shared/domain/documents';
import { Enrollment, EnrollmentHistory } from '../../../shared/domain/enrollments';
import { DossierPage } from './dossier-page';
import { UploadConfirm } from '../../../shared/ui/upload-confirm/upload-confirm';

const ENROLLMENT: Enrollment = {
  id: 'e1',
  studentUserId: 'u1',
  matricule: 'ETU-2026-AB12C345',
  formationId: 'f1',
  formationCode: 'M1-INFO',
  formationTitle: 'Master 1 Informatique',
  academicYear: '2026-2027',
  type: 'INSCRIPTION',
  status: 'INCOMPLET',
  createdAt: '2026-12-03T08:00:00Z',
  updatedAt: '2026-12-03T08:00:00Z',
};

const HISTORY: EnrollmentHistory[] = [
  {
    id: 'h1',
    enrollmentId: 'e1',
    fromStatus: null,
    toStatus: 'INCOMPLET',
    comment: 'Pièces manquantes : CNI',
    correlationId: 'c1',
    createdAt: '2026-12-03T08:00:00Z',
    kind: 'TRANSITION',
  },
];

/** Laisse passer la réponse précédente : les ressources qui en dépendent lancent alors leur requête. */
async function settle(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve));
  TestBed.tick();
}

const page = (content: Enrollment[]) => ({
  content,
  page: { size: 20, number: 0, totalElements: content.length, totalPages: content.length ? 1 : 0 },
});

/** Laisse passer la confirmation du fichier (asynchrone) avant l'envoi. */
const confirmed = () => new Promise((resolve) => setTimeout(resolve));

describe('DossierPage', () => {
  let fixture: ComponentFixture<DossierPage>;
  let http: HttpTestingController;
  let root: HTMLElement;

  async function open(enrollments: Enrollment[]) {
    TestBed.configureTestingModule({
      imports: [DossierPage],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        // L'étudiant confirme toujours son fichier.
        { provide: UploadConfirm, useValue: { confirm: () => Promise.resolve(true) } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(DossierPage);
    root = fixture.nativeElement;
    TestBed.tick();
    http.expectOne((r) => r.url === '/api/enrollments/my').flush(page(enrollments));
    await settle();
    if (enrollments.length) {
      http.expectOne(`/api/enrollments/${enrollments[0].id}/history`).flush(HISTORY);
    }
    await fixture.whenStable();
  }

  afterEach(() => http.verify());

  it("montre la demande, l'étape actuelle et l'historique", async () => {
    await open([
      ENROLLMENT,
      { ...ENROLLMENT, id: 'e0', status: 'REJETE', academicYear: '2025-2026' },
    ]);
    expect(root.querySelector('[data-testid="dossier-current"]')?.textContent).toContain(
      'Master 1 Informatique',
    );
    expect(root.querySelector('[data-testid="timeline-summary"]')).not.toBeNull();
    expect(root.querySelector('[data-testid="history-entry"]')?.textContent).toContain(
      'Pièces manquantes : CNI',
    );
    expect(root.textContent).toContain('Demandes précédentes');
  });

  it('sans demande, invite à en faire une', async () => {
    await open([]);
    expect(root.querySelector('[data-testid="state-empty"]')?.textContent).toContain(
      "Aucune demande d'inscription",
    );
  });

  it('un dossier INCOMPLET peut être soumis à nouveau ; demande et historique sont rechargés', async () => {
    await open([ENROLLMENT]);
    const resubmit = fixture.componentInstance.resubmit(ENROLLMENT);
    const post = http.expectOne('/api/enrollments/e1/resubmit');
    expect(post.request.method).toBe('POST');
    post.flush({ ...ENROLLMENT, status: 'SOUMIS' });
    await resubmit;
    TestBed.tick();
    http
      .expectOne((r) => r.url === '/api/enrollments/my')
      .flush(page([{ ...ENROLLMENT, status: 'SOUMIS' }]));
    http.expectOne('/api/enrollments/e1/history').flush(HISTORY);
  });

  it('affiche le refus de la nouvelle soumission (pièces encore manquantes)', async () => {
    await open([ENROLLMENT]);
    const resubmit = fixture.componentInstance.resubmit(ENROLLMENT);
    http
      .expectOne('/api/enrollments/e1/resubmit')
      .flush(
        { title: 'ENROLLMENT_INCOMPLETE', status: 422, detail: 'Pièces toujours manquantes : CNI' },
        { status: 422, statusText: 'Unprocessable Entity' },
      );
    await resubmit;
    await fixture.whenStable();
    expect(root.querySelector('[data-testid="dossier-error"]')?.textContent).toContain(
      'Pièces toujours manquantes : CNI',
    );
  });
});

describe('DossierPage — pièces à corriger', () => {
  const session = testSession('STUDENT');
  const documentsUrl = `/api/students/${session.userId}/documents`;
  let fixture: ComponentFixture<DossierPage>;
  let http: HttpTestingController;
  let root: HTMLElement;

  const doc = (
    docType: StudentDocument['docType'],
    complianceStatus: StudentDocument['complianceStatus'],
    extra: Partial<StudentDocument> = {},
  ): StudentDocument => ({
    id: `d-${docType}`,
    docType,
    originalFilename: `${docType.toLowerCase()}.pdf`,
    mimeType: 'application/pdf',
    sizeBytes: 2048,
    complianceStatus,
    uploadedAt: '2026-12-03T08:00:00Z',
    ...extra,
  });
  const REFUSED = [
    doc('CNI', 'CONFORME'),
    doc('BACCALAUREAT', 'NON_CONFORME', {
      rejectionReason: 'Document illisible : scannez-le en entier.',
    }),
    doc('RELEVE_NOTES', 'CONFORME'),
  ];

  async function open(documents: StudentDocument[], enrollment: Enrollment = ENROLLMENT) {
    sessionStorage.clear();
    TestBed.configureTestingModule({
      imports: [DossierPage],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        // L'étudiant confirme toujours son fichier.
        { provide: UploadConfirm, useValue: { confirm: () => Promise.resolve(true) } },
      ],
    });
    TestBed.inject(SessionService).start(session);
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(DossierPage);
    root = fixture.nativeElement;
    TestBed.tick();
    http.expectOne((r) => r.url === '/api/enrollments/my').flush(page([enrollment]));
    await settle();
    http.expectOne('/api/enrollments/e1/history').flush(HISTORY);
    http.expectOne(documentsUrl).flush(documents);
    await fixture.whenStable();
  }

  afterEach(() => {
    http.verify();
    sessionStorage.clear();
  });

  it('liste la pièce refusée avec son motif et la pièce absente ; la nouvelle soumission attend', async () => {
    await open(REFUSED);
    const items = [...root.querySelectorAll<HTMLElement>('[data-testid="fix-item"]')];
    expect(items.map((item) => item.dataset['doctype'])).toEqual(['BACCALAUREAT', 'PHOTO']);
    expect(root.querySelector('[data-testid="fix-reason"]')?.textContent).toContain(
      'Document illisible : scannez-le en entier.',
    );
    expect(root.querySelector('[data-testid="dossier-incomplete"]')?.textContent).toContain(
      '2 pièces',
    );
    expect(root.querySelector('[data-testid="upload-tips"]')).not.toBeNull();
    expect(root.querySelector('[data-testid="resubmit-hint"]')).not.toBeNull();
    expect(root.querySelector<HTMLButtonElement>('[data-testid="resubmit"]')?.disabled).toBe(true);
  });

  it("une pièce remplacée reste « en attente » même si la demande a été enregistrée depuis (réponse de l'étudiant)", async () => {
    // Entrée en INCOMPLET le 3, photo déposée le 5, demande enregistrée le 6 (réponse au message de l'agent).
    await open([...REFUSED, doc('PHOTO', 'EN_ATTENTE', { uploadedAt: '2026-12-05T08:00:00Z' })], {
      ...ENROLLMENT,
      statusChangedAt: '2026-12-03T08:00:00Z',
      updatedAt: '2026-12-06T08:00:00Z',
    });
    expect(fixture.componentInstance['toFix']()).toContainEqual({
      type: 'PHOTO',
      state: 'pending',
      reason: null,
    });
  });

  it('remplace la pièce refusée depuis le dossier, puis propose la nouvelle soumission', async () => {
    await open([...REFUSED, doc('PHOTO', 'EN_ATTENTE')]);
    const file = new File(['%PDF-1.4'], 'bac.pdf', { type: 'application/pdf' });
    const sending = fixture.componentInstance.replace('BACCALAUREAT', file);
    await confirmed();
    const upload = http.expectOne('/api/students/me/documents');
    expect(upload.request.method).toBe('POST');
    expect((upload.request.body as FormData).get('docType')).toBe('BACCALAUREAT');
    upload.flush(doc('BACCALAUREAT', 'EN_ATTENTE', { id: 'd-new' }));
    await sending;
    TestBed.tick();
    http
      .expectOne(documentsUrl)
      .flush([
        doc('CNI', 'CONFORME'),
        doc('BACCALAUREAT', 'EN_ATTENTE', { id: 'd-new', uploadedAt: '2026-12-04T08:00:00Z' }),
        doc('RELEVE_NOTES', 'CONFORME'),
        doc('PHOTO', 'EN_ATTENTE'),
      ]);
    await fixture.whenStable();
    expect(root.querySelector('[data-testid="fix-reason"]')).toBeNull();
    // Seule la pièce remplacée est rappelée ; la photo, déposée avant, attend simplement sa vérification.
    expect(
      [...root.querySelectorAll<HTMLElement>('[data-testid="fix-item"]')].map(
        (item) => item.dataset['doctype'],
      ),
    ).toEqual(['BACCALAUREAT']);
    expect(root.querySelector('[data-testid="dossier-incomplete"]')?.textContent).toContain(
      'il ne reste qu',
    );
    expect(root.querySelector<HTMLButtonElement>('[data-testid="resubmit"]')?.disabled).toBe(false);
  });

  it('refuse un fichier vide sans rien envoyer', async () => {
    await open(REFUSED);
    await fixture.componentInstance.replace(
      'BACCALAUREAT',
      new File([], 'vide.pdf', { type: 'application/pdf' }),
    );
    await fixture.whenStable();
    expect(root.querySelector('[data-testid="fix-error"]')?.textContent).toContain(
      'Le fichier est vide.',
    );
    http.expectNone('/api/students/me/documents');
  });
});

describe('DossierPage — réponse au service des inscriptions (amélioration 20)', () => {
  let fixture: ComponentFixture<DossierPage>;
  let http: HttpTestingController;
  let root: HTMLElement;

  const MESSAGE: EnrollmentHistory = {
    id: 'h2',
    enrollmentId: 'e1',
    fromStatus: 'SOUMIS',
    toStatus: 'SOUMIS',
    comment: 'Passez au bureau B12.',
    correlationId: 'c2',
    createdAt: '2026-12-04T08:00:00Z',
    kind: 'MESSAGE',
  };

  async function open(status: Enrollment['status'], history: EnrollmentHistory[]) {
    TestBed.configureTestingModule({
      imports: [DossierPage],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(DossierPage);
    root = fixture.nativeElement;
    TestBed.tick();
    http.expectOne((r) => r.url === '/api/enrollments/my').flush(page([{ ...ENROLLMENT, status }]));
    await settle();
    http.expectOne('/api/enrollments/e1/history').flush(history);
    await fixture.whenStable();
  }

  afterEach(() => http.verify());

  it("sans message de l'agent, aucun formulaire de réponse", async () => {
    await open('SOUMIS', HISTORY);
    expect(root.querySelector('[data-testid="reply-form"]')).toBeNull();
  });

  it('demande décidée : plus de réponse possible', async () => {
    await open('VALIDE', [...HISTORY, MESSAGE]);
    expect(root.querySelector('[data-testid="reply-form"]')).toBeNull();
  });

  it("répond au message de l'agent ; l'historique est rechargé", async () => {
    await open('SOUMIS', [...HISTORY, MESSAGE]);
    expect(root.querySelector('[data-testid="history-message"]')).not.toBeNull();
    const textarea = root.querySelector<HTMLTextAreaElement>('[data-testid="reply-text"]')!;
    textarea.value = '  Je passe demain.  ';
    textarea.dispatchEvent(new Event('input'));
    await fixture.whenStable();

    const sending = fixture.componentInstance.sendReply();
    const post = http.expectOne('/api/enrollments/e1/replies');
    expect(post.request.body).toEqual({ message: 'Je passe demain.' });
    post.flush({ ...MESSAGE, id: 'h3', kind: 'REPLY', comment: 'Je passe demain.' });
    await sending;
    TestBed.tick();
    http
      .expectOne('/api/enrollments/e1/history')
      .flush([
        ...HISTORY,
        MESSAGE,
        { ...MESSAGE, id: 'h3', kind: 'REPLY', comment: 'Je passe demain.' },
      ]);
    await fixture.whenStable();
    expect(root.querySelector('[data-testid="history-reply"]')?.textContent).toContain(
      'Votre réponse',
    );
    expect(textarea.value).toBe('');
  });

  it("montre dans l'historique le paiement signalé par le service Paiements", async () => {
    await open('SOUMIS', [
      ...HISTORY,
      {
        ...MESSAGE,
        id: 'h9',
        kind: 'PAYMENT',
        actorUserId: null,
        comment: "Frais d'inscription payés : paiement PAY-2026-00042 confirmé.",
      },
    ]);
    const entry = root.querySelector('[data-testid="history-payment"]');
    expect(entry?.textContent).toContain("Frais d'inscription payés");
    expect(root.textContent).toContain('PAY-2026-00042');
  });

  it('affiche le refus du service sous le formulaire', async () => {
    await open('SOUMIS', [...HISTORY, MESSAGE]);
    const textarea = root.querySelector<HTMLTextAreaElement>('[data-testid="reply-text"]')!;
    textarea.value = 'Bonjour';
    textarea.dispatchEvent(new Event('input'));
    const sending = fixture.componentInstance.sendReply();
    http.expectOne('/api/enrollments/e1/replies').flush(
      {
        title: 'FINAL_STATE',
        status: 409,
        detail: 'Une demande déjà VALIDE ou REJETE ne peut plus être modifiée.',
      },
      { status: 409, statusText: 'Conflict' },
    );
    await sending;
    await fixture.whenStable();
    expect(root.querySelector('[data-testid="reply-error"]')?.textContent).toContain(
      'ne peut plus être modifiée',
    );
  });
});
