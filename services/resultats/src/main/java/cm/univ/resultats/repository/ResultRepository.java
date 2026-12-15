
package cm.univ.resultats.repository;

import cm.univ.resultats.entity.Result;
import cm.univ.resultats.enums.ResultStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

@Repository
public interface ResultRepository extends JpaRepository<Result, Long> {

    // Tous les résultats d'un étudiant pour une période donnée.
    List<Result> findByStudentUserIdAndAcademicYearAndSemester(
            UUID studentUserId,
            String academicYear,
            Short semester
    );

    // Résultats d'un étudiant pour une période et un statut précis.
    List<Result> findByStudentUserIdAndAcademicYearAndSemesterAndStatus(
            UUID studentUserId,
            String academicYear,
            Short semester,
            ResultStatus status
    );

    // Tous les résultats d'un étudiant.
    List<Result> findByStudentUserId(UUID studentUserId);

    // Résultats d'un étudiant selon leur statut.
    List<Result> findByStudentUserIdAndStatus(
            UUID studentUserId,
            ResultStatus status
    );

    // Résultats filtrés par période et statut.
    List<Result> findByAcademicYearAndSemesterAndStatus(
            String academicYear,
            Short semester,
            ResultStatus status
    );

    // Vérifier si une note existe déjà pour un étudiant, une période et une UE.
    boolean existsByStudentUserIdAndAcademicYearAndSemesterAndCourseCode(
            UUID studentUserId,
            String academicYear,
            Short semester,
            String courseCode
    );
}
