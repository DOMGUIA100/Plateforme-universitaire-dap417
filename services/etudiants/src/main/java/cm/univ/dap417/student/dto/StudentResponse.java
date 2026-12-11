package cm.univ.dap417.student.dto;
import cm.univ.dap417.student.domain.Student;
import java.time.LocalDate; import java.util.UUID;
public record StudentResponse(UUID id, UUID userId, String matricule, String firstName, String lastName,
                              String fullName, String email, LocalDate birthDate, String phone, String address) {
    public static StudentResponse from(Student s){return new StudentResponse(s.getId(),s.getUserId(),s.getMatricule(),s.getFirstName(),s.getLastName(),s.getFirstName()+" "+s.getLastName(),s.getEmail(),s.getBirthDate(),s.getPhone(),s.getAddress());}
}
