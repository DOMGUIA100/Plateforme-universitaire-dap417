package cm.univ.dap417.auth.error;

/** Élément du champ {@code errors} d'un Problem (contrat : schéma FieldError). */
public record FieldErrorItem(String field, String message) {
}
