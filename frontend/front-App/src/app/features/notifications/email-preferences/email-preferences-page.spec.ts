import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { EmailPreferences, EmailPreferencesPage } from './email-preferences-page';

const PREFERENCES: EmailPreferences = {
  updatedAt: null,
  items: [
    { eventType: 'ENROLLMENT_REJECTED', email: true, mandatory: true },
    { eventType: 'PAYMENT_FAILED', email: true, mandatory: true },
    { eventType: 'ENROLLMENT_MESSAGE', email: true, mandatory: false },
    { eventType: 'DOCUMENT_REVIEWED', email: false, mandatory: false },
  ],
};

describe('EmailPreferencesPage (amélioration 23)', () => {
  let fixture: ComponentFixture<EmailPreferencesPage>;
  let http: HttpTestingController;
  let root: HTMLElement;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      imports: [EmailPreferencesPage],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(EmailPreferencesPage);
    root = fixture.nativeElement;
    TestBed.tick();
    http.expectOne('/api/notifications/my/preferences').flush(PREFERENCES);
    await fixture.whenStable();
  });

  afterEach(() => http.verify());

  const save = () => root.querySelector<HTMLButtonElement>('[data-testid="preferences-save"]')!;

  it('sépare les e-mails essentiels des e-mails au choix', () => {
    const mandatory = [...root.querySelectorAll('[data-testid="mandatory-email"]')];
    expect(mandatory).toHaveLength(2);
    expect(mandatory[0].textContent).toContain('Inscription rejetée');
    expect(mandatory[1].textContent).toContain('Paiement refusé');
    expect(root.querySelector('[data-testid="email-ENROLLMENT_MESSAGE"]')).not.toBeNull();
    expect(root.querySelector('[data-testid="email-ENROLLMENT_REJECTED"]')).toBeNull();
    expect(save().disabled).toBe(true);
  });

  it('enregistre les e-mails choisis, puis il ne reste rien à enregistrer', async () => {
    const page = fixture.componentInstance;
    page.toggle('ENROLLMENT_MESSAGE', false);
    page.toggle('DOCUMENT_REVIEWED', true);
    await fixture.whenStable();
    expect(page.hasUnsavedChanges()).toBe(true);
    expect(save().disabled).toBe(false);

    const saving = page.save();
    const put = http.expectOne('/api/notifications/my/preferences');
    expect(put.request.method).toBe('PUT');
    expect(put.request.body).toEqual({ emailEvents: ['DOCUMENT_REVIEWED'] });
    put.flush({
      updatedAt: '2026-12-15T08:00:00Z',
      items: [
        PREFERENCES.items[0],
        PREFERENCES.items[1],
        { eventType: 'ENROLLMENT_MESSAGE', email: false, mandatory: false },
        { eventType: 'DOCUMENT_REVIEWED', email: true, mandatory: false },
      ],
    });
    await saving;
    await fixture.whenStable();
    expect(page.hasUnsavedChanges()).toBe(false);
    expect(save().disabled).toBe(true);
  });

  it('revenir au réglage enregistré ne laisse rien à enregistrer', () => {
    const page = fixture.componentInstance;
    page.toggle('DOCUMENT_REVIEWED', true);
    page.toggle('DOCUMENT_REVIEWED', false);
    expect(page.hasUnsavedChanges()).toBe(false);
  });

  it('affiche le refus du service', async () => {
    const page = fixture.componentInstance;
    page.toggle('DOCUMENT_REVIEWED', true);
    const saving = page.save();
    http
      .expectOne('/api/notifications/my/preferences')
      .flush(
        { title: 'SERVICE_UNAVAILABLE', status: 503, detail: 'Service indisponible.' },
        { status: 503, statusText: 'Service Unavailable' },
      );
    await saving;
    await fixture.whenStable();
    expect(root.querySelector('[data-testid="preferences-error"]')).not.toBeNull();
    expect(page.hasUnsavedChanges()).toBe(true);
  });
});
