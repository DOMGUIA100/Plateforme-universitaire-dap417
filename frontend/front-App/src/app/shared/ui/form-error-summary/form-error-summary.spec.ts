import { Component, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';

import { FormErrorSummary } from './form-error-summary';

@Component({
  imports: [ReactiveFormsModule, FormErrorSummary],
  template: `
    <form [formGroup]="form">
      <app-form-error-summary [form]="form" [labels]="labels" [messageOf]="messageOf" />
      <input formControlName="name" />
      <input formControlName="email" />
    </form>
  `,
})
class Host {
  readonly form = new FormGroup({
    name: new FormControl('', { nonNullable: true, validators: Validators.required }),
    email: new FormControl('', { nonNullable: true, validators: Validators.email }),
  });
  readonly labels = { name: 'Nom', email: 'Adresse e-mail' };
  readonly messageOf = (name: string) =>
    name === 'name' ? 'Le nom est obligatoire.' : "L'adresse e-mail n'est pas valide.";
  readonly summary = viewChild.required(FormErrorSummary);
}

describe('FormErrorSummary', () => {
  async function setup() {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const root: HTMLElement = fixture.nativeElement;
    const summary = () => root.querySelector('[data-testid="form-error-summary"]');
    return { fixture, root, summary, host: fixture.componentInstance };
  }

  it("n'apparaît qu'après un envoi refusé", async () => {
    const { fixture, summary, host } = await setup();
    expect(summary()).toBeNull();
    host.summary().show();
    await fixture.whenStable();
    expect(summary()?.textContent).toContain('Une information est à corriger');
    expect(summary()?.textContent).toContain('Nom : Le nom est obligatoire.');
  });

  it('compte les erreurs et se met à jour pendant la correction, puis disparaît', async () => {
    const { fixture, summary, host } = await setup();
    host.form.controls.email.setValue('pas-une-adresse');
    host.summary().show();
    await fixture.whenStable();
    expect(summary()?.textContent).toContain('2 informations sont à corriger');

    host.form.controls.name.setValue('Amina');
    await fixture.whenStable();
    expect(summary()?.textContent).toContain('Une information est à corriger');
    expect(summary()?.textContent).not.toContain('Nom :');

    host.form.controls.email.setValue('amina@univ.cm');
    await fixture.whenStable();
    expect(summary()).toBeNull();
  });

  it('chaque lien place le curseur dans le champ concerné', async () => {
    const { fixture, root, host } = await setup();
    host.form.controls.email.setValue('x');
    host.summary().show();
    await fixture.whenStable();
    const links = root.querySelectorAll<HTMLAnchorElement>('[data-testid="form-error-link"]');
    links[1].click();
    expect(document.activeElement).toBe(root.querySelector('[formControlName="email"]'));
  });
});
