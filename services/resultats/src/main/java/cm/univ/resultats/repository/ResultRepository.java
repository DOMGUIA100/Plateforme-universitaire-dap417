package cm.univ.resultats.repository;

import cm.univ.resultats.domain.Result;
import cm.univ.resultats.domain.ResultStatus;
import cm.univ.resultats.domain.Semester;
import jakarta.persistence.LockModeType;
import jakarta.persistence.QueryHint;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.jpa.repository.QueryHints;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ResultRepository extends JpaRepository<Result, UUID> {
    String ORDER = " order by r.academicYear desc, r.semester asc, r.ueCode asc";

    @Query("select r from Result r where r.studentUserId = :student"
            + " and (:status is null or r.status = :status)"
            + " and (:year is null or r.academicYear = :year)"
            + " and (:semester is null or r.semester = :semester)" + ORDER)
    List<Result> search(@Param("student") UUID student, @Param("status") ResultStatus status,
                        @Param("year") String year, @Param("semester") Semester semester);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @QueryHints(@QueryHint(name = "jakarta.persistence.lock.timeout", value = "3000"))
    @Query("select r from Result r where r.studentUserId = :student and r.academicYear = :year"
            + " and r.semester = :semester and r.ueCode = :ueCode")
    Optional<Result> findForUpdate(@Param("student") UUID student, @Param("year") String year,
                                   @Param("semester") Semester semester, @Param("ueCode") String ueCode);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @QueryHints(@QueryHint(name = "jakarta.persistence.lock.timeout", value = "3000"))
    @Query("select r from Result r where r.status = cm.univ.resultats.domain.ResultStatus.BROUILLON"
            + " and r.academicYear = :year and r.semester = :semester" + ORDER)
    List<Result> draftsForUpdate(@Param("year") String year, @Param("semester") Semester semester);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @QueryHints(@QueryHint(name = "jakarta.persistence.lock.timeout", value = "3000"))
    @Query("select r from Result r where r.status = cm.univ.resultats.domain.ResultStatus.BROUILLON"
            + " and r.academicYear = :year and r.semester = :semester and r.ueCode in :ueCodes" + ORDER)
    List<Result> draftsForUpdate(@Param("year") String year, @Param("semester") Semester semester,
                                 @Param("ueCodes") Collection<String> ueCodes);
}
