import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { ChangePasswordPage } from './change-password-page';
import { ForgotPasswordPage } from './forgot-password-page';
import { ResetPasswordPage } from './reset-password-page';

function fill(root: HTMLElement, testId: string, value: string): void {
  const input = root.querySelector<HTMLInputElement>(`[data-testid="${testId}"]`)!;
  input.value = value;
  input.dispatchEvent(new Event('input'));
}

describe('Mot de passe', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('« oublié » : envoie l’adresse puis rassure sans dire si le compte existe', async () => {
    const fixture = TestBed.createComponent(ForgotPasswordPage);
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    fill(root, 'forgot-email', ' amina@univ.test ');
    fixture.componentInstance.submit();
    const request = http.expectOne('/api/auth/password/forgot');
    expect(request.request.body).toEqual({ email: 'amina@univ.test' });
    request.flush(null, { status: 202, statusText: 'Accepted' });
    await fixture.whenStable();
    expect(root.querySelector('[data-testid="forgot-sent"]')?.textContent).toContain(
      'Si un compte existe pour',
    );
  });

  it('nouveau mot de passe : exige la confirmation, envoie le jeton puis ouvre la connexion', async () => {
    const fixture = TestBed.createComponent(ResetPasswordPage);
    fixture.componentRef.setInput('token', 'abc');
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    fill(root, 'reset-password', 'Nouveau2026!');
    fill(root, 'reset-confirm', 'Autre2026!');
    fixture.componentInstance.submit();
    http.expectNone('/api/auth/password/reset');

    fill(root, 'reset-confirm', 'Nouveau2026!');
    fixture.componentInstance.submit();
    const request = http.expectOne('/api/auth/password/reset');
    expect(request.request.body).toEqual({ token: 'abc', newPassword: 'Nouveau2026!' });
    request.flush(null, { status: 204, statusText: 'No Content' });
    expect(navigate).toHaveBeenCalledWith(['/connexion'], { queryParams: { reinitialise: 1 } });
  });

  it('nouveau mot de passe : un lien expiré propose d’en demander un autre', async () => {
    const fixture = TestBed.createComponent(ResetPasswordPage);
    fixture.componentRef.setInput('token', 'vieux');
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    fill(root, 'reset-password', 'Nouveau2026!');
    fill(root, 'reset-confirm', 'Nouveau2026!');
    fixture.componentInstance.submit();
    http
      .expectOne('/api/auth/password/reset')
      .flush(
        {
          title: 'INVALID_RESET_TOKEN',
          status: 422,
          detail: "Ce lien n'est plus valable.",
          errors: [],
        },
        { status: 422, statusText: 'Unprocessable Entity' },
      );
    await fixture.whenStable();
    expect(root.querySelector('[data-testid="reset-error"] a')?.getAttribute('href')).toBe(
      '/mot-de-passe-oublie',
    );
  });

  it('changement : place l’erreur « mot de passe actuel incorrect » sous son champ', async () => {
    const fixture = TestBed.createComponent(ChangePasswordPage);
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    fill(root, 'password-current', 'mauvais');
    fill(root, 'password-new', 'Nouveau2026!');
    fill(root, 'password-confirm', 'Nouveau2026!');
    fixture.componentInstance.submit();
    const request = http.expectOne('/api/auth/password');
    expect(request.request.body).toEqual({
      currentPassword: 'mauvais',
      newPassword: 'Nouveau2026!',
    });
    request.flush(
      {
        title: 'VALIDATION_ERROR',
        status: 422,
        detail: 'Certains champs sont invalides.',
        errors: [{ field: 'currentPassword', message: 'Le mot de passe actuel est incorrect.' }],
      },
      { status: 422, statusText: 'Unprocessable Entity' },
    );
    await fixture.whenStable();
    expect(root.querySelector('mat-error')?.textContent).toContain(
      'Le mot de passe actuel est incorrect.',
    );
  });
});
