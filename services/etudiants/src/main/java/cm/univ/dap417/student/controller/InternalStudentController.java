package cm.univ.dap417.student.controller;

import cm.univ.dap417.student.dto.DossierSummaryResponse;
import cm.univ.dap417.student.service.StudentService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RestController;
import java.util.UUID;

@RestController
public class InternalStudentController {
    private final StudentService service;
    public InternalStudentController(StudentService service) { this.service = service; }

    @GetMapping("/api/students/internal/{userId}/dossier-summary")
    public DossierSummaryResponse dossier(@PathVariable UUID userId,
            @RequestHeader(value = "X-Internal-Service-Token", required = false) String token) {
        return service.dossierSummary(userId, token);
    }
}
