package cm.univ.dap417.enrollment.domain;

import org.junit.jupiter.api.Test;
import static org.assertj.core.api.Assertions.assertThat;

class EnrollmentStatusTest {
    @Test void valideAndRejeteAreFinal() {
        assertThat(EnrollmentStatus.VALIDE.isFinal()).isTrue();
        assertThat(EnrollmentStatus.REJETE.isFinal()).isTrue();
        assertThat(EnrollmentStatus.VALIDE.canTransitionTo(EnrollmentStatus.REJETE)).isFalse();
    }

    @Test void incompleteReturnsToSubmittedAfterDocumentsAreCompleted() {
        assertThat(EnrollmentStatus.INCOMPLET.canTransitionTo(EnrollmentStatus.SOUMIS)).isTrue();
        assertThat(EnrollmentStatus.INCOMPLET.canTransitionTo(EnrollmentStatus.EN_COURS_VERIFICATION)).isFalse();
        assertThat(EnrollmentStatus.INCOMPLET.canTransitionTo(EnrollmentStatus.VALIDE)).isFalse();
        assertThat(EnrollmentStatus.INCOMPLET.canTransitionTo(EnrollmentStatus.REJETE)).isFalse();
    }

    @Test void paymentOutageDoesNotCreateAnArtificialStateTransition() {
        assertThat(EnrollmentStatus.EN_COURS_VERIFICATION.canTransitionTo(EnrollmentStatus.A_VERIFIER)).isFalse();
    }
}
