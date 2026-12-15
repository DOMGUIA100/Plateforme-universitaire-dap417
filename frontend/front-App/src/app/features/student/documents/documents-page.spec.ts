import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { demoSession } from '../../../core/auth/demo-session';
import { SessionService } from '../../../core/auth/session.service';
import { StudentDocument } from '../../../shared/domain/documents';
import { DocumentsPage } from './documents-page';
import { UploadConfirm } from '../../../shared/ui/upload-confirm/upload-confirm';

const session = demoSession('STUDENT');
const listUrl = `/api/students/${session.userId}/documents`;

const DOCUMENTS: StudentDocument[] = [
  {
    id: 'd1',
    docType: 'CNI',
    originalFilename: 'cni.png',
    mimeType: 'image/png',
    sizeBytes: 1_048_576,
    complianceStatus: 'NON_CONFORME',
    rejectionReason: 'Photo illisible',
    uploadedAt: '2026-12-01T09:08:00Z',
  },
  {
    id: 'd2',
    docType: 'PHOTO',
    originalFilename: 'photo.jpg',
    mimeType: 'image/jpeg',
    sizeBytes: 245_760,
    complianceStatus: 'CONFORME',
    uploadedAt: '2026-12-01T09:12:00Z',
  },
];

/** Laisse passer la confirmation du fichier (asynchrone) avant l'envoi. */
const confirmed = () => new Promise((resolve) => setTimeout(resolve));

describe('DocumentsPage', () => {
  let fixture: ComponentFixture<DocumentsPage>;
  let http: HttpTestingController;
  let root: HTMLElement;

  async function open(respond: (request: ReturnType<HttpTestingController['expectOne']>) => void) {
    sessionStorage.clear();
    TestBed.configureTestingModule({
      imports: [DocumentsPage],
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
    fixture = TestBed.createComponent(DocumentsPage);
    root = fixture.nativeElement;
    TestBed.tick();
    respond(http.expectOne(listUrl));
    await fixture.whenStable();
  }

  afterEach(() => http.verify());

  it('affiche les 4 pièces exigées, leur état et le motif d’un refus', async () => {
    await open((r) => r.flush(DOCUMENTS));
    expect(root.querySelectorAll('[data-testid="document-card"]').length).toBe(4);
    expect(root.querySelector('[data-testid="documents-progress"]')?.textContent).toContain(
      '1 / 4',
    );
    expect(root.querySelector('[data-testid="document-rejection"]')?.textContent).toContain(
      'Photo illisible',
    );
    expect(root.querySelector('[data-doctype="BACCALAUREAT"]')?.textContent).toContain('À déposer');
  });

  it('refuse un fichier non accepté sans rien envoyer', async () => {
    await open((r) => r.flush([]));
    await fixture.componentInstance.upload(
      'CNI',
      new File(['x'], 'cni.gif', { type: 'image/gif' }),
    );
    await fixture.whenStable();
    http.expectNone('/api/students/me/documents');
    expect(
      root.querySelector('[data-doctype="CNI"] [data-testid="document-error"]')?.textContent,
    ).toContain('PDF, JPEG et PNG');
  });

  it('envoie le type et le fichier en multipart, puis recharge la liste', async () => {
    await open((r) => r.flush([]));
    const upload = fixture.componentInstance.upload(
      'BACCALAUREAT',
      new File(['%PDF'], 'bac.pdf', { type: 'application/pdf' }),
    );
    await confirmed();
    const post = http.expectOne('/api/students/me/documents');
    const body = post.request.body as FormData;
    expect(body.get('docType')).toBe('BACCALAUREAT');
    expect((body.get('file') as File).name).toBe('bac.pdf');
    post.flush(
      { ...DOCUMENTS[1], id: 'd3', docType: 'BACCALAUREAT' },
      { status: 201, statusText: 'Created' },
    );
    await upload;
    TestBed.tick();
    http.expectOne(listUrl).flush(DOCUMENTS);
  });

  it('affiche sous la pièce le refus du service (413)', async () => {
    await open((r) => r.flush([]));
    const upload = fixture.componentInstance.upload(
      'PHOTO',
      new File(['x'], 'photo.png', { type: 'image/png' }),
    );
    await confirmed();
    http
      .expectOne('/api/students/me/documents')
      .flush(
        { title: 'PAYLOAD_TOO_LARGE', status: 413, detail: 'Le fichier dépasse 5 Mo.' },
        { status: 413, statusText: 'Payload Too Large' },
      );
    await upload;
    await fixture.whenStable();
    expect(
      root.querySelector('[data-doctype="PHOTO"] [data-testid="document-error"]')?.textContent,
    ).toContain('Le fichier dépasse 5 Mo.');
  });

  it('sans profil (404), invite à le créer', async () => {
    await open((r) =>
      r.flush({ title: 'NOT_FOUND', status: 404 }, { status: 404, statusText: 'Not Found' }),
    );
    expect(root.querySelector('[data-testid="documents-no-profile"]')).not.toBeNull();
  });
});
