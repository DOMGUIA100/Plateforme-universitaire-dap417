
package cm.univ.resultats.controller;

import cm.univ.resultats.dto.CreateResultRequest;
import cm.univ.resultats.dto.PublishResultsRequest;
import cm.univ.resultats.dto.ResultListResponse;
import cm.univ.resultats.dto.ResultResponse;
import cm.univ.resultats.service.ResultService;

import jakarta.validation.Valid;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/results")
public class ResultController {

    private final ResultService resultService;

    public ResultController(ResultService resultService) {
        this.resultService = resultService;
    }

    /**
     * Consultation des notes publiÃ©es de l'Ã©tudiant connectÃ©.
     *
     * currentUserId sera fourni par le contexte JWT
     * lorsque le contrat Auth sera disponible.
     */
    @GetMapping("/my")
    public ResponseEntity<ResultListResponse> getMyResults(
            @RequestParam String academicYear,
            @RequestParam Short semester,
            @RequestHeader("X-User-Id") UUID currentUserId
    ) {

        List<ResultResponse> results =
                resultService.getMyPublishedResults(
                        currentUserId,
                        academicYear,
                        semester
                );

        return ResponseEntity.ok(new ResultListResponse(results));
    }

    /**
     * Consultation des notes publiÃ©es d'un Ã©tudiant.
     *
     * La vÃ©rification des droits d'accÃ¨s sera intÃ©grÃ©e
     * avec le mÃ©canisme JWT du service Auth.
     */
    @GetMapping("/student/{userId}")
    public ResponseEntity<List<ResultResponse>> getStudentResults(
            @PathVariable UUID userId
    ) {

        return ResponseEntity.ok(
                resultService.getStudentPublishedResults(userId)
        );
    }

    /**
     * CrÃ©ation d'une note en brouillon.
     *
     * Endpoint Ã  protÃ©ger par ROLE_ACADEMIC_AGENT.
     */
    @PostMapping
    public ResponseEntity<ResultResponse> createResult(
            @Valid @RequestBody CreateResultRequest request
    ) {

        ResultResponse response = resultService.createDraft(request);

        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    /**
     * Publication groupÃ©e des notes.
     *
     * Endpoint Ã  protÃ©ger par ROLE_ACADEMIC_AGENT.
     * L'identifiant du validateur sera rÃ©cupÃ©rÃ© du JWT.
     */
    @PatchMapping("/publish")
    public ResponseEntity<List<ResultResponse>> publishResults(
            @Valid @RequestBody PublishResultsRequest request,
            @RequestHeader("X-Validated-By") UUID validatedBy
    ) {

        return ResponseEntity.ok(
                resultService.publishResults(request, validatedBy)
        );
    }
}

