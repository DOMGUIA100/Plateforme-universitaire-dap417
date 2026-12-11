package cm.univ.dap417.enrollment.controller;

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

    @PostMapping({"/api/enrollments", "/api/inscriptions"})
    public ResponseEntity<EnrollmentResponse> submit(@Valid @RequestBody EnrollmentSubmitRequest request,
                                                     @AuthenticationPrincipal AppPrincipal principal) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.submit(request, principal));
    }

    @GetMapping({"/api/enrollments/my", "/api/inscriptions/my", "/api/inscriptions/moi"})
    public Page<EnrollmentResponse> mine(@RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size,
            @RequestParam(name = "taille", required = false) Integer taille,
            @AuthenticationPrincipal AppPrincipal principal) {
        return service.myEnrollments(principal, PageRequest.of(Math.max(page, 0), clamp(taille == null ? size : taille)));
    }

    @GetMapping({"/api/enrollments/{id}", "/api/inscriptions/{id}"})
    public EnrollmentResponse get(@PathVariable UUID id, @AuthenticationPrincipal AppPrincipal principal) {
        return service.getById(id, principal);
    }

    @GetMapping({"/api/enrollments/{id}/history", "/api/inscriptions/{id}/historique"})
    public List<EnrollmentHistoryResponse> history(@PathVariable UUID id,
                                                   @AuthenticationPrincipal AppPrincipal principal) {
        return service.history(id, principal);
    }

    @GetMapping({"/api/enrollments", "/api/inscriptions"})
    public Page<EnrollmentResponse> list(
            @RequestParam(required = false) EnrollmentStatus status,
            @RequestParam(name = "statut", required = false) EnrollmentStatus statut,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size,
            @RequestParam(name = "taille", required = false) Integer taille,
            @AuthenticationPrincipal AppPrincipal principal) {
        return service.list(status == null ? statut : status,
                PageRequest.of(Math.max(page, 0), clamp(taille == null ? size : taille)), principal);
    }

    @PatchMapping({"/api/enrollments/{id}/take", "/api/inscriptions/{id}/prise-en-charge"})
    public EnrollmentResponse take(@PathVariable UUID id, @AuthenticationPrincipal AppPrincipal principal) {
        return service.takeForReview(id, principal);
    }

    @PatchMapping({"/api/enrollments/{id}/decide", "/api/inscriptions/{id}/decision"})
    public EnrollmentResponse decide(@PathVariable UUID id, @Valid @RequestBody DecisionRequest request,
                                     @AuthenticationPrincipal AppPrincipal principal) {
        return service.decide(id, request, principal);
    }

    @PostMapping({"/api/enrollments/{id}/resubmit", "/api/inscriptions/{id}/renvoyer"})
    public EnrollmentResponse resubmit(@PathVariable UUID id, @AuthenticationPrincipal AppPrincipal principal) {
        return service.resubmit(id, principal);
    }

    private int clamp(int value) { return Math.min(Math.max(value, 1), 20); }
}
