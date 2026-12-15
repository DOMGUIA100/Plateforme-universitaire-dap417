package cm.univ.paiements.dto;

import jakarta.validation.constraints.Size;

/** Confirmation à la caisse (BF9) : référence du reçu ou remarque, gardée avec le paiement (RG5). */
public record OfflineConfirmationRequest(
        @Size(max = 500, message = "Le commentaire ne doit pas dépasser 500 caractères.") String comment) { }
