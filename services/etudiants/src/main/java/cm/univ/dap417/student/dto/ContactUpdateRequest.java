package cm.univ.dap417.student.dto;

import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/**
 * Coordonnées modifiables par l'étudiant lui-même. Le nom, la date de naissance et le matricule
 * restent figés (pièces d'identité vérifiées) : leur correction passe par le service des inscriptions.
 * Une valeur vide efface la coordonnée.
 */
public record ContactUpdateRequest(
        @Pattern(regexp = "^$|^[+0-9() .-]{6,30}$", message = "Le format du téléphone est invalide.") String phone,
        @Size(max = 500, message = "L'adresse ne doit pas dépasser 500 caractères.") String address) { }
