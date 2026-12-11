import { TestBed } from '@angular/core/testing';

import { demoSession } from './demo-session';
import { SessionService } from './session.service';

describe('SessionService', () => {
  beforeEach(() => sessionStorage.clear());

  it("n'a pas de session au départ", () => {
    const service = TestBed.inject(SessionService);
    expect(service.isActive()).toBe(false);
    expect(service.role()).toBeNull();
  });

  it('démarre, conserve puis termine une session', () => {
    const service = TestBed.inject(SessionService);
    service.start(demoSession('STUDENT'));

    expect(service.isActive()).toBe(true);
    expect(service.role()).toBe('STUDENT');
    expect(service.displayName()).toBe('Amina MANGA');
    expect(sessionStorage.getItem('dap417.session')).not.toBeNull();

    service.end();
    expect(service.isActive()).toBe(false);
    expect(sessionStorage.getItem('dap417.session')).toBeNull();
  });

  it('considère une session expirée comme inactive', () => {
    const service = TestBed.inject(SessionService);
    const session = demoSession('ADMIN', 0);
    service.start(session);
    expect(service.isActive(session.expiresAt + 1)).toBe(false);
  });

  it('restaure la session après un rechargement de page', () => {
    sessionStorage.setItem('dap417.session', JSON.stringify(demoSession('FINANCE_AGENT')));
    const service = TestBed.inject(SessionService);
    expect(service.role()).toBe('FINANCE_AGENT');
  });

  it('ignore une session stockée illisible ou au rôle inconnu', () => {
    sessionStorage.setItem(
      'dap417.session',
      JSON.stringify({ ...demoSession('STUDENT'), role: 'SUPER_ADMIN' }),
    );
    const service = TestBed.inject(SessionService);
    expect(service.role()).toBeNull();
    expect(sessionStorage.getItem('dap417.session')).toBeNull();
  });

  it('vérifie les rôles', () => {
    const service = TestBed.inject(SessionService);
    service.start(demoSession('INSCRIPTION_AGENT'));
    expect(service.hasRole('INSCRIPTION_AGENT', 'ADMIN')).toBe(true);
    expect(service.hasRole('STUDENT')).toBe(false);
  });
});
