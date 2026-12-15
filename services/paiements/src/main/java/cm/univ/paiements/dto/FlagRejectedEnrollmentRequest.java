package cm.univ.paiements.dto;

import jakarta.validation.constraints.NotNull;
import java.util.UUID;

public record FlagRejectedEnrollmentRequest(
        @NotNull UUID enrollmentId
) {
}