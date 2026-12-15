import { TestBed } from '@angular/core/testing';

import { StatusBadge, statusExplanation, statusStyle } from './status-badge';

describe('StatusBadge', () => {
  it('affiche le libellé et le ton du statut', async () => {
    const fixture = TestBed.createComponent(StatusBadge);
    fixture.componentRef.setInput('status', 'NON_CONFORME');
    await fixture.whenStable();
    const host = fixture.nativeElement as HTMLElement;

    expect(host.textContent).toContain('Non conforme');
    expect(host.classList).toContain('tone-danger');
    expect(host.getAttribute('data-status')).toBe('NON_CONFORME');
    expect(host.querySelector('mat-icon')?.getAttribute('aria-hidden')).toBe('true');
  });

  it('adapte le libellé au domaine (une note VALIDE est « Publiée »)', () => {
    expect(statusStyle('VALIDE').label).toBe('Validé');
    expect(statusStyle('VALIDE', 'result').label).toBe('Publié');
  });

  it('reste lisible pour un statut inconnu', () => {
    expect(statusStyle('EN_REVISION')).toEqual({
      label: 'En revision',
      tone: 'neutral',
      icon: 'info',
    });
  });

  it('couvre toutes les valeurs des énumérations du contrat', () => {
    const values = [
      'SOUMIS',
      'EN_COURS_VERIFICATION',
      'INCOMPLET',
      'A_VERIFIER',
      'VALIDE',
      'REJETE',
      'EN_ATTENTE',
      'CONFIRME',
      'ECHOUE',
      'ANNULE',
      'CONFORME',
      'NON_CONFORME',
      'BROUILLON',
      'UP',
      'DOWN',
      'UNKNOWN',
    ];
    for (const value of values) {
      expect(statusStyle(value).icon, value).not.toBe('info');
    }
  });

  it('point 15 : explique le statut, selon le domaine quand le sens change', () => {
    expect(statusExplanation('EN_ATTENTE', 'payment')).toContain('pas encore confirmé');
    expect(statusExplanation('EN_ATTENTE', 'document')).toContain('vérification par un agent');
    expect(statusExplanation('VALIDE', 'result')).toContain('ne peut plus être modifiée');
    expect(statusExplanation('INCOMPLET')).toContain('remplacer');
    expect(statusExplanation('EN_REVISION')).toBeNull();
  });

  it('point 15 : badge expliqué = focusable au clavier ; sinon, pas de tabulation inutile', async () => {
    const fixture = TestBed.createComponent(StatusBadge);
    fixture.componentRef.setInput('status', 'INCOMPLET');
    await fixture.whenStable();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.getAttribute('tabindex')).toBe('0');
    fixture.componentRef.setInput('status', 'EN_REVISION');
    await fixture.whenStable();
    expect(host.hasAttribute('tabindex')).toBe(false);
  });
});
