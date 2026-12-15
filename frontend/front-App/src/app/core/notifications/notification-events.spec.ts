import { eventStyle, relativeTime } from './notification-events';

describe('relativeTime', () => {
  const now = Date.parse('2026-12-06T12:00:00Z');

  it("dit « à l'instant » sous une minute", () => {
    expect(relativeTime('2026-12-06T11:59:30Z', now)).toBe("à l'instant");
  });

  it('exprime les minutes, les heures et les jours en français', () => {
    expect(relativeTime('2026-12-06T11:55:00Z', now)).toBe('il y a 5 minutes');
    expect(relativeTime('2026-12-06T09:00:00Z', now)).toBe('il y a 3 heures');
    expect(relativeTime('2026-12-05T12:00:00Z', now)).toBe('hier');
  });
});

describe('eventStyle', () => {
  it('renvoie vers la page où agir', () => {
    expect(eventStyle('ENROLLMENT_INCOMPLETE').link).toBe('/etudiant/dossier');
    expect(eventStyle('PAYMENT_FAILED').link).toBe('/etudiant/paiements');
    expect(eventStyle('RESULTS_PUBLISHED').link).toBe('/etudiant/resultats');
    expect(eventStyle('ENROLLMENT_REMINDER').link).toBe('/etudiant/dossier');
    expect(eventStyle('AGENT_DIGEST').link).toBe('/agent/inscriptions');
  });
});
