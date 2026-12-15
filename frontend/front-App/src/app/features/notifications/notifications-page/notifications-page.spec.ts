import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import {
  MatSnackBar,
  MatSnackBarDismiss,
  MatSnackBarRef,
  TextOnlySnackBar,
} from '@angular/material/snack-bar';
import { provideRouter } from '@angular/router';
import { Subject } from 'rxjs';

import { testSession } from '../../../core/auth/test-session';
import { SessionService } from '../../../core/auth/session.service';
import { MARK_ALL_UNDO_MS, NotificationsPage } from './notifications-page';

const UNREAD = {
  id: 'n1',
  eventType: 'ENROLLMENT_VALIDATED',
  title: 'Inscription validée',
  message: 'Votre inscription est validée.',
  read: false,
  createdAt: '2026-12-05T11:00:00Z',
  readAt: null,
};

const page = (content: unknown[]) => ({
  content,
  page: { size: 20, number: 0, totalElements: content.length, totalPages: 1 },
});

describe('NotificationsPage', () => {
  let fixture: ComponentFixture<NotificationsPage>;
  let http: HttpTestingController;
  let root: HTMLElement;

  beforeEach(async () => {
    sessionStorage.clear();
    TestBed.configureTestingModule({
      imports: [NotificationsPage],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    TestBed.inject(SessionService).start(testSession('STUDENT'));
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(NotificationsPage);
    root = fixture.nativeElement;
    TestBed.tick();
    http.expectOne('/api/notifications/my/unread-count').flush({ count: 1 });
    http.expectOne((r) => r.url === '/api/notifications/my').flush(page([UNREAD]));
    await fixture.whenStable();
  });

  afterEach(() => http.verify());

  it('affiche les notifications et le nombre de non lues', () => {
    expect(root.querySelectorAll('[data-testid="notification"]').length).toBe(1);
    expect(root.textContent).toContain('1 notification non lue');
    expect(root.textContent).toContain('Non lue : ');
  });

  it('marque une notification comme lue puis actualise le compteur', async () => {
    root.querySelector<HTMLButtonElement>('[data-testid="mark-read"]')!.click();
    const patch = http.expectOne('/api/notifications/n1/read');
    expect(patch.request.method).toBe('PATCH');
    patch.flush({ ...UNREAD, read: true, readAt: '2026-12-06T08:00:00Z' });
    await new Promise((resolve) => setTimeout(resolve));
    TestBed.tick();
    http.expectOne('/api/notifications/my/unread-count').flush({ count: 0 });
    await fixture.whenStable();

    expect(root.querySelector('[data-testid="mark-read"]')).toBeNull();
    expect(root.textContent).toContain('Vous êtes à jour.');
  });

  function answerUndo(dismissedByAction: boolean) {
    const dismissed = new Subject<MatSnackBarDismiss>();
    const open = vi
      .spyOn(TestBed.inject(MatSnackBar), 'open')
      .mockReturnValue({
        afterDismissed: () => dismissed,
      } as unknown as MatSnackBarRef<TextOnlySnackBar>);
    return {
      open,
      dismiss: () => {
        dismissed.next({ dismissedByAction });
        dismissed.complete();
      },
    };
  }

  it('point 12 : tout marquer comme lu paraît immédiat, mais n’est envoyé qu’à la fin du délai d’annulation', async () => {
    const undo = answerUndo(false);
    root.querySelector<HTMLButtonElement>('[data-testid="mark-all-read"]')!.click();
    await fixture.whenStable();
    expect(undo.open).toHaveBeenCalledWith('1 notification marquée comme lue.', 'Annuler', {
      duration: MARK_ALL_UNDO_MS,
    });
    expect(root.textContent).toContain('Vous êtes à jour.');
    expect(root.querySelector('[data-testid="mark-read"]')).toBeNull();
    http.expectNone('/api/notifications/my/read-all');

    undo.dismiss();
    await new Promise((resolve) => setTimeout(resolve));
    const patch = http.expectOne('/api/notifications/my/read-all');
    expect(patch.request.method).toBe('PATCH');
    patch.flush({ count: 1 });
    await new Promise((resolve) => setTimeout(resolve));
    TestBed.tick();
    http
      .expectOne((r) => r.url === '/api/notifications/my')
      .flush(page([{ ...UNREAD, read: true }]));
    http.expectOne('/api/notifications/my/unread-count').flush({ count: 0 });
    await fixture.whenStable();

    expect(root.querySelector('[data-testid="mark-all-read"]')).toBeNull();
    expect(root.textContent).toContain('Vous êtes à jour.');
  });

  it('point 12 : « Annuler » remet les notifications non lues sans rien envoyer', async () => {
    const undo = answerUndo(true);
    root.querySelector<HTMLButtonElement>('[data-testid="mark-all-read"]')!.click();
    await fixture.whenStable();
    undo.dismiss();
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();

    http.expectNone('/api/notifications/my/read-all');
    expect(undo.open).toHaveBeenLastCalledWith(
      'Annulé : vos notifications restent non lues.',
      'OK',
      { duration: 4000 },
    );
    expect(root.textContent).toContain('1 notification non lue');
    expect(root.querySelector('[data-testid="mark-read"]')).not.toBeNull();
    expect(root.querySelector('[data-testid="mark-all-read"]')).not.toBeNull();
  });

  it('point 12 : un échec après le délai remet la liste en l’état et le dit', async () => {
    const undo = answerUndo(false);
    root.querySelector<HTMLButtonElement>('[data-testid="mark-all-read"]')!.click();
    await fixture.whenStable();
    undo.dismiss();
    await new Promise((resolve) => setTimeout(resolve));
    http
      .expectOne('/api/notifications/my/read-all')
      .flush(null, { status: 503, statusText: 'Service Unavailable' });
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();

    expect(String(undo.open.mock.lastCall?.[0])).toContain(
      "Les notifications n'ont pas été marquées comme lues.",
    );
    expect(root.textContent).toContain('1 notification non lue');
  });

  it("signale l'échec sans modifier la liste", async () => {
    const snackBar = TestBed.inject(MatSnackBar);
    const open = vi.spyOn(snackBar, 'open');
    root.querySelector<HTMLButtonElement>('[data-testid="mark-read"]')!.click();
    http
      .expectOne('/api/notifications/n1/read')
      .flush(null, { status: 503, statusText: 'Service Unavailable' });
    await fixture.whenStable();

    expect(open).toHaveBeenCalled();
    expect(root.querySelector('[data-testid="mark-read"]')).not.toBeNull();
  });

  it('filtre les non lues', async () => {
    root.querySelector<HTMLElement>('[data-testid="filter-unread"] button')!.click();
    TestBed.tick();
    const request = http.expectOne((r) => r.url === '/api/notifications/my');
    expect(request.request.params.get('unreadOnly')).toBe('true');
    request.flush(page([]));
    await fixture.whenStable();
    expect(root.textContent).toContain('Aucune notification non lue');
  });
});
