package cm.univ.dap417.student.dto;

import cm.univ.dap417.student.domain.Student;

import java.util.UUID;

/** Résultat de recherche d'un étudiant : de quoi le reconnaître sans exposer tout son profil. */
public record StudentSummary(UUID userId, String matricule, String fullName, String email) {
    public static StudentSummary from(Student s) {
        return new StudentSummary(s.getUserId(), s.getMatricule(), s.getFirstName() + " " + s.getLastName(), s.getEmail());
    }
}
