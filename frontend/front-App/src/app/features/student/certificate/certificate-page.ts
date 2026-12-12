import { DatePipe } from '@angular/common';
import { httpResource } from '@angular/common/http';
import { Component, computed } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';

import { Page } from '../../../core/api/api-models';
import { APP_NAME } from '../../../core/layout/page-title.strategy';
import { ENROLLMENT_TYPE_LABELS, Enrollment, Student } from '../../../shared/domain/enrollments';

/**
 * Attestation d'inscription imprimable (inscription validée uniquement).
 * Pas de PDF généré côté serveur : la page a une mise en page d'impression, et le navigateur
 * propose « Enregistrer au format PDF ». La référence permet au service de retrouver la demande.
 */
@Component({
  selector: 'app-certificate-page',
  imports: [DatePipe, RouterLink, MatButtonModule, MatIconModule],
  templateUrl: './certificate-page.html',
  styleUrls: ['../../../shared/ui/page.scss', './certificate-page.scss'],
})
export class CertificatePage {
  protected readonly appName = APP_NAME;
  protected readonly typeLabels = ENROLLMENT_TYPE_LABELS;
  protected readonly today = new Date();

  protected readonly enrollments = httpResource<Page<Enrollment>>(() => ({
    url: '/api/enrollments/my',
    params: { page: 0, size: 1 },
  }));
  protected readonly profile = httpResource<Student>(() => '/api/students/me');

  protected readonly validated = computed(() => {
    const latest = this.enrollments.hasValue() ? this.enrollments.value().content[0] : undefined;
    return latest?.status === 'VALIDE' ? latest : null;
  });
  protected readonly loading = computed(() => this.enrollments.isLoading() || this.profile.isLoading());

  protected print(): void {
    window.print();
  }
}
