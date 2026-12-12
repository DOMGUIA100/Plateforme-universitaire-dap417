package cm.univ.dap417.enrollment.dto;

import cm.univ.dap417.enrollment.domain.EnrollmentStatus;

import java.util.Map;

/** Nombre de demandes par statut (tous les statuts présents, 0 compris) : compteurs de la file de l'agent. */
public record EnrollmentStatsResponse(Map<EnrollmentStatus, Long> counts) {
}
