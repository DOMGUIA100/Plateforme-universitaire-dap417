package cm.univ.dap417.student.controller;

import cm.univ.dap417.student.common.AppPrincipal;
import cm.univ.dap417.student.domain.DocumentType;
import cm.univ.dap417.student.dto.*;
import cm.univ.dap417.student.service.StudentService;
import jakarta.validation.Valid;
import org.springframework.core.io.FileSystemResource;
import org.springframework.http.*;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/students")
public class StudentController {
    private final StudentService service;

    public StudentController(StudentService service) { this.service = service; }

    @PostMapping("/profile")
    public ResponseEntity<StudentResponse> createProfile(@Valid @RequestBody ProfileRequest request,
                                                          @AuthenticationPrincipal AppPrincipal principal) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.createProfile(request, principal));
    }

    @GetMapping("/me")
    public StudentResponse me(@AuthenticationPrincipal AppPrincipal principal) {
        return service.getMyProfile(principal);
    }

    @PatchMapping("/me")
    public StudentResponse updateContact(@Valid @RequestBody ContactUpdateRequest request,
                                         @AuthenticationPrincipal AppPrincipal principal) {
        return service.updateContact(request, principal);
    }

    @GetMapping("/search")
    public java.util.List<cm.univ.dap417.student.dto.StudentSummary> search(@RequestParam(name = "q", required = false) String q,
            @AuthenticationPrincipal AppPrincipal principal) {
        return service.search(q, principal);
    }

    @GetMapping("/{userId}")
    public StudentResponse byUser(@PathVariable UUID userId, @AuthenticationPrincipal AppPrincipal principal) {
        return service.getProfile(userId, principal);
    }

    @PostMapping(value = "/me/documents", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<DocumentResponse> upload(@RequestParam DocumentType docType,
                                                   @RequestPart("file") MultipartFile file,
                                                   @AuthenticationPrincipal AppPrincipal principal) throws IOException {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.upload(docType, file, principal));
    }

    @GetMapping("/{userId}/documents")
    public List<DocumentResponse> documents(@PathVariable UUID userId,
                                            @AuthenticationPrincipal AppPrincipal principal) {
        return service.listDocuments(userId, principal);
    }

    @GetMapping("/documents/{documentId}/download")
    public ResponseEntity<FileSystemResource> download(@PathVariable UUID documentId,
                                                       @AuthenticationPrincipal AppPrincipal principal) throws IOException {
        var item = service.download(documentId, principal);
        String filename = java.net.URLEncoder.encode(item.filename(), StandardCharsets.UTF_8).replace("+", "%20");
        return ResponseEntity.ok().contentType(MediaType.parseMediaType(item.mimeType()))
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename*=UTF-8''" + filename)
                .body(new FileSystemResource(item.path()));
    }

    @PatchMapping("/documents/{documentId}/review")
    public DocumentResponse review(@PathVariable UUID documentId, @Valid @RequestBody ReviewRequest request,
                                   @AuthenticationPrincipal AppPrincipal principal) {
        return service.review(documentId, request, principal);
    }
}
