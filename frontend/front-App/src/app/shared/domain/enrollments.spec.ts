import { Enrollment, reviewerLabel, shortName } from './enrollments';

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
