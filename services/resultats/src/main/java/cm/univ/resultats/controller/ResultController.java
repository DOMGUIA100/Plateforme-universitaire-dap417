package cm.univ.resultats.controller;

import cm.univ.resultats.common.ApiException;
import cm.univ.resultats.common.AppPrincipal;
import cm.univ.resultats.domain.Semester;
import cm.univ.resultats.dto.ResultDtos;
import cm.univ.resultats.dto.ResultDtos.*;
import cm.univ.resultats.service.ResultService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Pattern;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;

/** Routes du contrat (tag Results) : BF10 saisie, import et publication ; BF11 consultation. */
@RestController
@Validated
@RequestMapping("/api/results")
public class ResultController {
    private static final Set<String> CSV_TYPES = Set.of("text/csv", "text/plain", "application/csv",
            "application/vnd.ms-excel", "application/octet-stream");
    private final ResultService service;

    public ResultController(ResultService service) { this.service = service; }

    @GetMapping("/my")
    public List<ResultResponse> mine(
            @AuthenticationPrincipal AppPrincipal principal,
            @RequestParam(required = false)
            @Pattern(regexp = ResultDtos.ACADEMIC_YEAR_PATTERN, message = ResultDtos.ACADEMIC_YEAR_MESSAGE) String academicYear,
            @RequestParam(required = false) Semester semester) {
        return service.mine(principal, academicYear, semester);
    }

    @GetMapping("/student/{userId}")
    public List<ResultResponse> ofStudent(
            @AuthenticationPrincipal AppPrincipal principal, @PathVariable UUID userId,
            @RequestParam(required = false)
            @Pattern(regexp = ResultDtos.ACADEMIC_YEAR_PATTERN, message = ResultDtos.ACADEMIC_YEAR_MESSAGE) String academicYear,
            @RequestParam(required = false) Semester semester) {
        return service.ofStudent(principal, userId, academicYear, semester);
    }

    @PostMapping(consumes = MediaType.APPLICATION_JSON_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    public ResultResponse draft(@AuthenticationPrincipal AppPrincipal principal,
                                @Valid @RequestBody ResultDraftRequest request) {
        return service.draft(principal, request);
    }

    @PostMapping(path = "/import", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    public ResultImportReport importCsv(@AuthenticationPrincipal AppPrincipal principal,
                                        @RequestPart("file") MultipartFile file) throws IOException {
        String type = file.getContentType() == null ? "" : file.getContentType().toLowerCase(Locale.ROOT);
        String name = file.getOriginalFilename() == null ? "" : file.getOriginalFilename().toLowerCase(Locale.ROOT);
        boolean csv = name.endsWith(".csv") || CSV_TYPES.stream().anyMatch(type::startsWith);
        if (!csv) {
            throw new ApiException(HttpStatus.UNSUPPORTED_MEDIA_TYPE, "UNSUPPORTED_MEDIA_TYPE",
                    "Le fichier doit être un CSV (séparateur « ; »).");
        }
        return service.importCsv(principal, file.getInputStream());
    }

    @PatchMapping(path = "/publication", consumes = MediaType.APPLICATION_JSON_VALUE)
    public ResultPublicationReport publish(@AuthenticationPrincipal AppPrincipal principal,
                                           @Valid @RequestBody ResultPublicationRequest request) {
        return service.publish(principal, request);
    }
}
