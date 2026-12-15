
package cm.univ.resultats.service;

import cm.univ.resultats.dto.CreateResultRequest;
import cm.univ.resultats.dto.PublishResultsRequest;
import cm.univ.resultats.dto.ResultResponse;
import cm.univ.resultats.entity.Result;
import cm.univ.resultats.enums.ResultStatus;
import cm.univ.resultats.repository.ResultRepository;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;

@Service
@Transactional
public class ResultService {

    private final ResultRepository resultRepository;

    public ResultService(ResultRepository resultRepository) {
        this.resultRepository = resultRepository;
    }

    /**
     * Enregistre une nouvelle note en brouillon.
     */
    public ResultResponse createDraft(CreateResultRequest request) {

        boolean alreadyExists =
                resultRepository.existsByStudentUserIdAndAcademicYearAndSemesterAndCourseCode(
                        request.studentUserId(),
                        request.academicYear(),
                        request.semester(),
                        request.courseCode()
                );

        if (alreadyExists) {
            throw new IllegalStateException(
                    "Une note existe déjà pour cet étudiant, cette UE et cette période."
            );
        }

        Result result = new Result();

        result.setStudentUserId(request.studentUserId());
        result.setMatricule(request.matricule());
        result.setAcademicYear(request.academicYear());
        result.setSemester(request.semester());
        result.setCourseCode(request.courseCode());
        result.setCourseTitle(request.courseTitle());
        result.setCredits(request.credits());
        result.setScore(request.score());

        result.setStatus(ResultStatus.BROUILLON);
        result.setValidatedBy(null);
        result.setValidatedAt(null);

        Result savedResult = resultRepository.save(result);

        return ResultResponse.fromEntity(savedResult);
    }

    /**
     * Consulte uniquement les notes validées de l'étudiant connecté.
     * Respecte la règle RG4.
     */
    @Transactional(readOnly = true)
    public List<ResultResponse> getMyPublishedResults(
            UUID currentUserId,
            String academicYear,
            Short semester
    ) {

        return resultRepository
                .findByStudentUserIdAndAcademicYearAndSemesterAndStatus(
                        currentUserId,
                        academicYear,
                        semester,
                        ResultStatus.VALIDE
                )
                .stream()
                .map(ResultResponse::fromEntity)
                .toList();
    }

    /**
     * Consulte uniquement les notes publiées d'un étudiant.
     */
    @Transactional(readOnly = true)
    public List<ResultResponse> getStudentPublishedResults(UUID studentUserId) {

        return resultRepository
                .findByStudentUserIdAndStatus(
                        studentUserId,
                        ResultStatus.VALIDE
                )
                .stream()
                .map(ResultResponse::fromEntity)
                .toList();
    }

    /**
     * Consulte toutes les notes d'un étudiant.
     * Réservé à l'agent académique via le contrôle d'accès du contrôleur.
     */
    @Transactional(readOnly = true)
    public List<ResultResponse> getStudentAllResults(UUID studentUserId) {

        return resultRepository.findByStudentUserId(studentUserId)
                .stream()
                .map(ResultResponse::fromEntity)
                .toList();
    }

    /**
     * Valide et publie un ensemble de notes.
     */
    public List<ResultResponse> publishResults(
            PublishResultsRequest request,
            UUID validatedBy
    ) {

        if (validatedBy == null) {
            throw new IllegalArgumentException(
                    "L'identifiant de l'agent validateur est obligatoire."
            );
        }

        List<Long> resultIds = request.resultIds();

        if (resultIds == null || resultIds.isEmpty()) {
            throw new IllegalArgumentException(
                    "La liste des résultats à publier est vide."
            );
        }

        Set<Long> uniqueIds = new HashSet<>(resultIds);

        if (uniqueIds.size() != resultIds.size()) {
            throw new IllegalArgumentException(
                    "La liste contient des identifiants en double."
            );
        }

        List<Result> results = resultRepository.findAllById(uniqueIds);

        if (results.size() != uniqueIds.size()) {
            throw new IllegalArgumentException(
                    "Un ou plusieurs résultats sont introuvables."
            );
        }

        for (Result result : results) {
            if (result.getStatus() != ResultStatus.BROUILLON) {
                throw new IllegalStateException(
                        "Seuls les résultats en brouillon peuvent être publiés."
                );
            }
        }

        LocalDateTime validationDate = LocalDateTime.now();

        for (Result result : results) {
            result.setStatus(ResultStatus.VALIDE);
            result.setValidatedBy(validatedBy);
            result.setValidatedAt(validationDate);
        }

        return resultRepository.saveAll(results)
                .stream()
                .map(ResultResponse::fromEntity)
                .toList();
    }
}
