import { HttpEventType, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { DocumentUploader, UPLOAD_CANCELLED } from './documents';

describe('DocumentUploader (amélioration 29)', () => {
  let uploader: DocumentUploader;
  let http: HttpTestingController;
  const pdf = () => new File([new Uint8Array(1000)], 'cni.pdf', { type: 'application/pdf' });

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    uploader = TestBed.inject(DocumentUploader);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it("suit l'avancement réel puis termine", async () => {
    const done = uploader.upload('CNI', pdf());
    const request = http.expectOne('/api/students/me/documents');
    expect(request.request.reportProgress).toBe(true);
    request.event({ type: HttpEventType.UploadProgress, loaded: 640, total: 1000 });
    expect(uploader.progress()).toBe(64);
    request.event({ type: HttpEventType.UploadProgress, loaded: 1000, total: 1000 });
    expect(uploader.progress()).toBe(99);
    request.flush({});
    expect(await done).toBeNull();
    expect(uploader.progress()).toBeNull();
  });

  it("s'annule sans erreur", async () => {
    const done = uploader.upload('CNI', pdf());
    const request = http.expectOne('/api/students/me/documents');
    uploader.cancel();
    expect(await done).toBe(UPLOAD_CANCELLED);
    expect(request.cancelled).toBe(true);
    expect(uploader.progress()).toBeNull();
  });

  it('refuse un fichier invalide sans requête', async () => {
    expect(
      await uploader.upload('CNI', new File([], 'vide.pdf', { type: 'application/pdf' })),
    ).toBe('Le fichier est vide.');
  });
});
