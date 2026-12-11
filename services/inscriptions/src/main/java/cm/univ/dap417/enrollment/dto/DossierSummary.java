package cm.univ.dap417.enrollment.dto;

import java.util.List;
import java.util.UUID;

/** DTO consommant la réponse interne française du service Étudiants. */
public record DossierSummary(
        UUID studentId, UUID userId, String matricule, String fullName, String email,
        List<String> missingDocs,
        boolean allDocsCompliant) { }
