package cm.univ.paiements.dto;

import cm.univ.paiements.domain.PaymentChannel;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

import java.util.UUID;

/** Paiement des frais d'une inscription (BF8) ; montant entier en FCFA (CONVENTIONS §7). */
public record PaymentCreateRequest(
        @NotNull(message = "L'inscription est obligatoire.") UUID enrollmentId,
        @NotNull(message = "Le montant est obligatoire.")
        @Min(value = 1, message = "Le montant doit être d'au moins 1 FCFA.")
        @Max(value = 100_000_000, message = "Le montant est trop élevé.") Long amount,
        @NotNull(message = "Le moyen de paiement est obligatoire.") PaymentChannel channel) { }
