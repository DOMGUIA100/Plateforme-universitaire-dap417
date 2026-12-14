package cm.univ.dap417.enrollment.controller;

import cm.univ.dap417.enrollment.common.ApiException;
import cm.univ.dap417.enrollment.common.AppPrincipal;
import cm.univ.dap417.enrollment.domain.EnrollmentStatus;
import cm.univ.dap417.enrollment.dto.*;
import cm.univ.dap417.enrollment.service.EnrollmentService;
import jakarta.validation.Valid;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
public class EnrollmentController {
    private final EnrollmentService service;

    public EnrollmentController(EnrollmentService service) { this.service = service; }

    @GetMapping("/api/formations")
    public List<FormationResponse> formations(@AuthenticationPrincipal AppPrincipal principal) {
        return service.formations(principal);
    }

    @PostMapping("/api/enrollments")
    public ResponseEntity<EnrollmentResponse> submit(@Valid @RequestBody EnrollmentSubmitRequest request,
                                                     @AuthenticationPrincipal AppPrincipal principal) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.submit(request, principal));
    }

    @GetMapping("/api/enrollments/my")
    public Page<EnrollmentResponse> mine(@RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size,
            @AuthenticationPrincipal AppPrincipal principal) {
        return service.myEnrollments(principal, PageRequest.of(Math.max(page, 0), clamp(size)));
    }

    @GetMapping("/api/enrollments/{id}")
    public EnrollmentResponse get(@PathVariable UUID id, @AuthenticationPrincipal AppPrincipal principal) {
        return service.getById(id, principal);
    }

    @GetMapping("/api/enrollments/{id}/history")
    public List<EnrollmentHistoryResponse> history(@PathVariable UUID id,
                                                   @AuthenticationPrincipal AppPrincipal principal) {
        return service.history(id, principal);
    }

    @GetMapping("/api/enrollments")
    public Page<EnrollmentResponse> list(
            @RequestParam(required = false) EnrollmentStatus status,
            @RequestParam(required = false) String academicYear,
            @RequestParam(required = false) String q,
            @RequestParam(defaultValue = "oldest") String sort,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size,
            @AuthenticationPrincipal AppPrincipal principal) {
        if (q != null && q.length() > 100) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "VALIDATION_ERROR", "La recherche est limitée à 100 caractères.");
        }
        boolean newestFirst = switch (sort) {
            case "newest" -> true;
            case "oldest" -> false;
            default -> throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "VALIDATION_ERROR",
                    "Tri inconnu : utilisez « oldest » ou « newest ».");
        };
        return service.list(status, academicYear, q, newestFirst, PageRequest.of(Math.max(page, 0), clamp(size)), principal);
    }

    @GetMapping("/api/enrollments/stats")
    public EnrollmentStatsResponse stats(@AuthenticationPrincipal AppPrincipal principal) {
        return service.stats(principal);
    }

    @PatchMapping("/api/enrollments/{id}/take")
    public EnrollmentResponse take(@PathVariable UUID id, @AuthenticationPrincipal AppPrincipal principal) {
        return service.takeForReview(id, principal);
    }

    @PatchMapping("/api/enrollments/{id}/decide")
    public EnrollmentResponse decide(@PathVariable UUID id, @Valid @RequestBody DecisionRequest request,
                                     @AuthenticationPrincipal AppPrincipal principal) {
        return service.decide(id, request, principal);
    }

    @PostMapping("/api/enrollments/{id}/messages")
    @ResponseStatus(HttpStatus.CREATED)
    public EnrollmentHistoryResponse message(@PathVariable UUID id, @Valid @RequestBody StudentMessageRequest request,
                                             @AuthenticationPrincipal AppPrincipal principal) {
        return service.sendMessage(id, request, principal);
    }

    @PostMapping("/api/enrollments/{id}/replies")
    @ResponseStatus(HttpStatus.CREATED)
    public EnrollmentHistoryResponse reply(@PathVariable UUID id, @Valid @RequestBody StudentMessageRequest request,
                                           @AuthenticationPrincipal AppPrincipal principal) {
        return service.reply(id, request, principal);
    }

    @PostMapping("/api/enrollments/{id}/resubmit")
    public EnrollmentResponse resubmit(@PathVariable UUID id, @AuthenticationPrincipal AppPrincipal principal) {
        return service.resubmit(id, principal);
    }

    private int clamp(int value) { return Math.min(Math.max(value, 1), 20); }
}
