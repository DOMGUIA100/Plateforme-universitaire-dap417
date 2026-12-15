package cm.univ.dap417.student.repository;
import cm.univ.dap417.student.domain.Student;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.List;
import java.util.Optional; import java.util.UUID;
public interface StudentRepository extends JpaRepository<Student,UUID> {
    Optional<Student> findByUserId(UUID userId);
    boolean existsByUserId(UUID userId);
    /** Recherche par matricule, nom, prénom ou nom complet (dans les deux ordres), sans tenir compte de la casse. */
    @Query("select s from Student s where lower(s.matricule) like :pattern escape '\\'"
            + " or lower(s.firstName) like :pattern escape '\\' or lower(s.lastName) like :pattern escape '\\'"
            + " or lower(concat(s.firstName, ' ', s.lastName)) like :pattern escape '\\'"
            + " or lower(concat(s.lastName, ' ', s.firstName)) like :pattern escape '\\'"
            + " order by s.lastName, s.firstName")
    List<Student> search(@Param("pattern") String pattern, Pageable pageable);
}
