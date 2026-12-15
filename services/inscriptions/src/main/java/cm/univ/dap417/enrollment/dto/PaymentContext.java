package cm.univ.dap417.enrollment.dto;

import java.util.UUID;

/**
 * Ce que le service Paiements vérifie avant d'accepter un paiement : à qui appartient la demande, où elle en est
 * et combien coûte la formation (montant entier en FCFA).
 */
public record PaymentContext(UUID enrollmentId, UUID studentUserId, String status, long tuitionFee,
                             String formationTitle, String academicYear) { }
