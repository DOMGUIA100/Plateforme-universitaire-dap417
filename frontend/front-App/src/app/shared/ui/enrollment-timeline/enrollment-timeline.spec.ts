import { TestBed } from '@angular/core/testing';

import { EnrollmentStatus, EnrollmentTimeline, timelineFor } from './enrollment-timeline';

describe('timelineFor', () => {
  it('suit la machine à états du dossier (cahier §6)', () => {
    const states = (status: EnrollmentStatus) => timelineFor(status).steps.map((s) => s.state);
    expect(states('SOUMIS')).toEqual(['current', 'upcoming', 'upcoming']);
    expect(states('INCOMPLET')).toEqual(['done', 'attention', 'upcoming']);
    expect(states('EN_COURS_VERIFICATION')).toEqual(['done', 'current', 'upcoming']);
    expect(states('A_VERIFIER')).toEqual(['done', 'attention', 'upcoming']);
    expect(states('VALIDE')).toEqual(['done', 'done', 'success']);
    expect(states('REJETE')).toEqual(['done', 'done', 'failure']);
  });
});

describe('EnrollmentTimeline', () => {
  async function render(status: EnrollmentStatus): Promise<HTMLElement> {
    const fixture = TestBed.createComponent(EnrollmentTimeline);
    fixture.componentRef.setInput('status', status);
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  it("marque l'étape courante pour les lecteurs d'écran", async () => {
    const root = await render('EN_COURS_VERIFICATION');
    const current = root.querySelectorAll('[aria-current="step"]');
    expect(current.length).toBe(1);
    expect(current[0].textContent).toContain('Vérification');
    expect(current[0].textContent).toContain('(en cours)');
    expect(root.querySelector('ol')?.getAttribute('aria-label')).toBe('Progression du dossier');
  });

  it("n'a plus d'étape courante quand la décision est prise", async () => {
    const root = await render('VALIDE');
    expect(root.querySelector('[aria-current="step"]')).toBeNull();
    expect(root.querySelector('[data-testid="timeline-summary"]')?.textContent).toContain(
      'Votre inscription est validée.',
    );
  });

  it("dit à l'étudiant ce qui va se passer ensuite, ou ce qu'il doit faire", async () => {
    const waiting = await render('SOUMIS');
    const next = waiting.querySelector('[data-testid="timeline-next"]');
    expect(next?.textContent).toContain('Et ensuite ?');
    expect(next?.textContent).toContain('3 jours ouvrés');
    expect(next?.classList.contains('todo')).toBe(false);
  });

  it("signale l'action attendue quand le dossier est incomplet", async () => {
    const root = await render('INCOMPLET');
    const next = root.querySelector('[data-testid="timeline-next"]');
    expect(next?.textContent).toContain('À faire :');
    expect(next?.classList.contains('todo')).toBe(true);
  });
});
