import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { testSession } from '../../../core/auth/test-session';
import { SessionService } from '../../../core/auth/session.service';
import { Student } from '../../../shared/domain/enrollments';
import { ProfilePage } from './profile-page';

const STUDENT: Student = {
  id: 's1',
  userId: 'u1',
  matricule: 'ETU-2026-AB12C345',
  firstName: 'Amina',
  lastName: 'MANGA',
  fullName: 'Amina MANGA',
  email: 'amina.manga@univ.test',
  birthDate: '2004-03-12',
  phone: null,
  address: null,
};

const notFound = { status: 404, statusText: 'Not Found' };

describe('ProfilePage', () => {
  let fixture: ComponentFixture<ProfilePage>;
  let http: HttpTestingController;
  let root: HTMLElement;

  async function open(respond: (request: ReturnType<HttpTestingController['expectOne']>) => void) {
    sessionStorage.clear();
    TestBed.configureTestingModule({
      imports: [ProfilePage],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    TestBed.inject(SessionService).start(testSession('STUDENT'));
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ProfilePage);
    root = fixture.nativeElement;
    TestBed.tick();
    respond(http.expectOne('/api/students/me'));
    await fixture.whenStable();
  }

  afterEach(() => http.verify());

  it('affiche le profil existant et son matricule, sans formulaire ouvert', async () => {
    await open((r) => r.flush(STUDENT));
    expect(root.querySelector('[data-testid="matricule"]')?.textContent).toContain(
      'ETU-2026-AB12C345',
    );
    expect(root.textContent).toContain('Non renseigné');
    expect(root.querySelector('form')).toBeNull();
  });

  it('modifie le téléphone et l’adresse, puis affiche le profil mis à jour', async () => {
    await open((r) => r.flush(STUDENT));
    root.querySelector<HTMLButtonElement>('[data-testid="contact-edit"]')!.click();
    await fixture.whenStable();
    const phone = root.querySelector<HTMLInputElement>('[data-testid="contact-phone"]')!;
    phone.value = '+237 677 11 22 33';
    phone.dispatchEvent(new Event('input'));
    fixture.componentInstance.saveContact();
    const patch = http.expectOne('/api/students/me');
    expect(patch.request.method).toBe('PATCH');
    expect(patch.request.body).toEqual({ phone: '+237 677 11 22 33', address: '' });
    patch.flush({ ...STUDENT, phone: '+237 677 11 22 33' });
    await fixture.whenStable();
    expect(root.querySelector('[data-testid="contact-form"]')).toBeNull();
    expect(root.textContent).toContain('+237 677 11 22 33');
  });

  it('refuse un téléphone mal formé sans rien envoyer', async () => {
    await open((r) => r.flush(STUDENT));
    root.querySelector<HTMLButtonElement>('[data-testid="contact-edit"]')!.click();
    await fixture.whenStable();
    const phone = root.querySelector<HTMLInputElement>('[data-testid="contact-phone"]')!;
    phone.value = 'abc';
    phone.dispatchEvent(new Event('input'));
    fixture.componentInstance.saveContact();
    await fixture.whenStable();
    http.expectNone('/api/students/me');
    expect(root.querySelector('[data-testid="contact-form"] mat-error')?.textContent).toContain(
      'Numéro invalide',
    );
  });

  it('sans profil (404), propose le formulaire pré-rempli avec le nom du compte', async () => {
    await open((r) => r.flush({ title: 'NOT_FOUND', status: 404 }, notFound));
    const firstName = root.querySelector<HTMLInputElement>('input[formcontrolname="firstName"]')!;
    const lastName = root.querySelector<HTMLInputElement>('input[formcontrolname="lastName"]')!;
    expect(firstName.value).toBe('Amina');
    expect(lastName.value).toBe('MANGA');
  });

  it('envoie le profil sans les champs vides, puis affiche le matricule attribué', async () => {
    await open((r) => r.flush({ title: 'NOT_FOUND', status: 404 }, notFound));
    const phone = root.querySelector<HTMLInputElement>('input[formcontrolname="phone"]')!;
    phone.value = ' +237 6 90 00 00 00 ';
    phone.dispatchEvent(new Event('input'));
    fixture.componentInstance.submit();

    const post = http.expectOne('/api/students/profile');
    expect(post.request.method).toBe('POST');
    expect(post.request.body).toEqual({
      firstName: 'Amina',
      lastName: 'MANGA',
      phone: '+237 6 90 00 00 00',
    });
    post.flush(STUDENT, { status: 201, statusText: 'Created' });
    await fixture.whenStable();
    expect(root.querySelector('[data-testid="matricule"]')?.textContent).toContain(
      'ETU-2026-AB12C345',
    );
  });

  it('refuse une date de naissance future sans rien envoyer', async () => {
    await open((r) => r.flush({ title: 'NOT_FOUND', status: 404 }, notFound));
    const birthDate = root.querySelector<HTMLInputElement>('input[formcontrolname="birthDate"]')!;
    birthDate.value = '2999-01-01';
    birthDate.dispatchEvent(new Event('input'));
    fixture.componentInstance.submit();
    await fixture.whenStable();
    http.expectNone('/api/students/profile');
    expect(root.textContent).toContain('La date de naissance doit être une date passée.');
  });

  it('place sous le bon champ une erreur 422 du service', async () => {
    await open((r) => r.flush({ title: 'NOT_FOUND', status: 404 }, notFound));
    fixture.componentInstance.submit();
    http
      .expectOne('/api/students/profile')
      .flush(
        {
          title: 'VALIDATION_ERROR',
          status: 422,
          detail: 'Données invalides',
          errors: [{ field: 'lastName', message: 'Nom refusé.' }],
        },
        { status: 422, statusText: 'Unprocessable Entity' },
      );
    await fixture.whenStable();
    expect(root.textContent).toContain('Nom refusé.');
  });
});
