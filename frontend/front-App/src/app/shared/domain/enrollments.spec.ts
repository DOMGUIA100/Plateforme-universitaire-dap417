import {
  Enrollment,
  Formation,
  closingLabel,
  daysUntil,
  deadlineNotice,
  reviewerLabel,
  shortName,
} from './enrollments';

describe('shortName', () => {
  it('abrège le nom de famille', () => {
    expect(shortName('Paul NDONGO')).toBe('Paul N.');
    expect(shortName('Jean  Paul  ekotto')).toBe('Jean E.');
  });

  it('garde un prénom seul, la partie locale d’une adresse, et rien pour une valeur vide', () => {
    expect(shortName('Paul')).toBe('Paul');
    expect(shortName('agent.inscriptions@univ.test')).toBe('agent.inscriptions');
    expect(shortName(null)).toBe('');
    expect(shortName('  ')).toBe('');
  });
});

describe('reviewerLabel', () => {
  const base = {
    status: 'EN_COURS_VERIFICATION',
    reviewerId: 'agent-1',
    reviewerName: 'Paul NDONGO',
  } as Enrollment;

  it('dit « vous » à l’agent qui traite la demande, et le nom court aux autres', () => {
    expect(reviewerLabel(base, 'agent-1')).toBe('vous');
    expect(reviewerLabel(base, 'agent-2')).toBe('Paul N.');
  });

  it('ne montre rien hors vérification ou sans agent connu', () => {
    expect(reviewerLabel({ ...base, status: 'VALIDE' }, 'agent-2')).toBe('');
    expect(reviewerLabel({ ...base, reviewerName: null }, 'agent-2')).toBe('');
  });
});

describe('date limite (amélioration 22)', () => {
  const now = new Date(2026, 11, 15, 18, 30);
  const formation = (id: string, closesOn: string | null): Formation =>
    ({
      id,
      code: id,
      title: `Formation ${id}`,
      academicYear: '2026-2027',
      tuitionFee: 1,
      closesOn,
    }) as Formation;

  it('compte les jours de calendrier, le dernier jour compris', () => {
    expect(daysUntil('2026-12-15', now)).toBe(0);
    expect(daysUntil('2026-12-16', now)).toBe(1);
    expect(daysUntil('2027-02-28', now)).toBe(75);
    expect(daysUntil('2026-12-14', now)).toBe(-1);
    expect(closingLabel(0)).toBe("aujourd'hui");
    expect(closingLabel(1)).toBe('demain');
    expect(closingLabel(12)).toBe('dans 12 jours');
  });

  const formations = [
    formation('a', '2027-02-28'),
    formation('b', '2026-12-20'),
    formation('c', null),
  ];

  it('sans demande : la clôture la plus proche parmi les formations ouvertes', () => {
    expect(deadlineNotice(formations, null, now)).toEqual({
      formation: formations[1],
      days: 5,
      incomplete: false,
    });
    expect(deadlineNotice([formation('c', null)], null, now)).toBeNull();
  });

  it('dossier incomplet : la clôture de sa formation ; demande en cours : rien', () => {
    const incomplete = { status: 'INCOMPLET', formationId: 'a' } as Enrollment;
    expect(deadlineNotice(formations, incomplete, now)).toEqual({
      formation: formations[0],
      days: 75,
      incomplete: true,
    });
    expect(deadlineNotice(formations, { ...incomplete, status: 'SOUMIS' }, now)).toBeNull();
    expect(deadlineNotice(formations, { ...incomplete, status: 'REJETE' }, now)?.formation.id).toBe(
      'b',
    );
  });
});
