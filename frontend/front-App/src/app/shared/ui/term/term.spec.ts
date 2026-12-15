import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatTooltip } from '@angular/material/tooltip';
import { By } from '@angular/platform-browser';

import { GLOSSARY, GLOSSARY_ORDER } from '../../domain/glossary';
import { Term } from './term';

@Component({
  imports: [Term],
  template: `<p>Total des <app-term key="CREDITS">crédits</app-term>.</p>`,
})
class Host {}

describe('Term (point 15)', () => {
  it('garde le texte de la page, se focalise au clavier et porte la définition', async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const term = fixture.debugElement.query(By.directive(Term));
    expect(fixture.nativeElement.textContent).toContain('Total des crédits.');
    expect(term.nativeElement.getAttribute('tabindex')).toBe('0');
    expect(term.injector.get(MatTooltip).message).toBe(GLOSSARY.CREDITS.text);
  });

  it('chaque mot du lexique a une définition courte et compréhensible', () => {
    for (const key of GLOSSARY_ORDER) {
      expect(GLOSSARY[key].text.length).toBeGreaterThan(30);
      expect(GLOSSARY[key].text.length).toBeLessThan(200);
    }
  });
});
