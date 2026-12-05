package cm.univ.dap417.enrollment.domain;
import org.junit.jupiter.api.Test; import static org.assertj.core.api.Assertions.assertThat;
class EnrollmentStatusTest {
 @Test void valideAndRejeteAreFinal(){assertThat(EnrollmentStatus.VALIDE.isFinal()).isTrue();assertThat(EnrollmentStatus.REJETE.isFinal()).isTrue();assertThat(EnrollmentStatus.VALIDE.canTransitionTo(EnrollmentStatus.REJETE)).isFalse();}
 @Test void incompleteCannotBeValidated(){assertThat(EnrollmentStatus.INCOMPLET.canTransitionTo(EnrollmentStatus.VALIDE)).isFalse();assertThat(EnrollmentStatus.INCOMPLET.canTransitionTo(EnrollmentStatus.SOUMIS)).isTrue();}
 @Test void paymentFailureCanMoveToAVerifierAndLaterBeValidated(){assertThat(EnrollmentStatus.EN_COURS_VERIFICATION.canTransitionTo(EnrollmentStatus.A_VERIFIER)).isTrue();assertThat(EnrollmentStatus.A_VERIFIER.canTransitionTo(EnrollmentStatus.VALIDE)).isTrue();}
}
