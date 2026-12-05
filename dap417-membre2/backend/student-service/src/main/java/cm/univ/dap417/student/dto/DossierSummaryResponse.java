package cm.univ.dap417.student.dto;
import java.util.List; import java.util.UUID;
public record DossierSummaryResponse(UUID studentId, UUID userId, String matricule, String fullName,
                                     String email, List<String> missingDocs, boolean allDocsCompliant) {}
