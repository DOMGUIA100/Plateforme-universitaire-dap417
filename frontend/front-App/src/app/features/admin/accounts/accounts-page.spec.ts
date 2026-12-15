import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { testSession } from '../../../core/auth/test-session';
import { SessionService } from '../../../core/auth/session.service';
import { AccountsPage, SEARCH_DEBOUNCE_MS } from './accounts-page';
import { User } from './role-change-dialog';

const admin = testSession('ADMIN');

const USERS: User[] = [
  {
    id: 'u1',
    email: 'amina.manga@univ.test',
    firstName: 'Amina',
    lastName: 'MANGA',
    role: 'STUDENT',
    enabled: true,
    createdAt: '2026-09-01T08:15:00Z',
  },
  {
    id: admin.userId,
    email: admin.email,
    firstName: 'Admin',
    lastName: 'PRINCIPAL',
    role: 'ADMIN',
    enabled: true,
    createdAt: '2026-08-01T08:00:00Z',
  },
];

const page = (content: User[]) => ({
  content,
  page: { size: 20, number: 0, totalElements: content.length, totalPages: 1 },
});

describe('AccountsPage', () => {
  let fixture: ComponentFixture<AccountsPage>;
  let http: HttpTestingController;
  let root: HTMLElement;

  beforeEach(async () => {
    sessionStorage.clear();
    TestBed.configureTestingModule({
      imports: [AccountsPage],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    TestBed.inject(SessionService).start(admin);
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AccountsPage);
    root = fixture.nativeElement;
    TestBed.tick();
    http.expectOne((r) => r.url === '/api/auth/users').flush(page(USERS));
    await fixture.whenStable();
  });

  afterEach(() => http.verify());

  it("liste les comptes et empêche l'administrateur de modifier son propre rôle", () => {
    expect(root.textContent).toContain('MANGA Amina');
    expect(root.querySelectorAll('[data-testid="edit-role"]').length).toBe(1);
    expect(root.textContent).toContain('Votre compte');
  });

  it('envoie le nouveau rôle puis recharge la liste', async () => {
    const save = fixture.componentInstance.saveRole(USERS[0], 'FINANCE_AGENT');
    const patch = http.expectOne('/api/auth/users/u1/role');
    expect(patch.request.method).toBe('PATCH');
    expect(patch.request.body).toEqual({ role: 'FINANCE_AGENT' });
    patch.flush({ ...USERS[0], role: 'FINANCE_AGENT' });
    await save;
    TestBed.tick();
    http.expectOne((r) => r.url === '/api/auth/users').flush(page(USERS));
  });

  it('recherche après une pause de frappe, en repartant de la première page', async () => {
    vi.useFakeTimers();
    try {
      const input = root.querySelector<HTMLInputElement>('[data-testid="search"]')!;
      input.value = ' manga ';
      input.dispatchEvent(new Event('input'));
      vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS);
    } finally {
      vi.useRealTimers();
    }
    TestBed.tick();
    const request = http.expectOne((r) => r.url === '/api/auth/users');
    expect(request.request.params.get('q')).toBe('manga');
    expect(request.request.params.get('page')).toBe('0');
    request.flush(page([]));
  });
});
