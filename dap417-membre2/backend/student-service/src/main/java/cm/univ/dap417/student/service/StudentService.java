package cm.univ.dap417.student.service;

import cm.univ.dap417.student.common.*;
import cm.univ.dap417.student.domain.*;
import cm.univ.dap417.student.dto.*;
import cm.univ.dap417.student.repository.*;
import org.slf4j.MDC;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.io.IOException;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.time.LocalDateTime;
import java.util.*;

@Service
public class StudentService {
    private final StudentRepository students; private final StudentDocumentRepository documents;
    private final AuditLogRepository audits; private final DocumentStorageService storage;
    private final StudentNotificationClient notifications; private final String internalToken;
    public StudentService(StudentRepository students,StudentDocumentRepository documents,AuditLogRepository audits,
                          DocumentStorageService storage,StudentNotificationClient notifications,
                          @Value("${security.internal-token:dev-internal-token-change-me-32chars}") String internalToken){
        this.students=students;this.documents=documents;this.audits=audits;this.storage=storage;this.notifications=notifications;this.internalToken=internalToken;
    }
    @Transactional
    public StudentResponse createProfile(ProfileRequest request,AppPrincipal principal){
        if(students.existsByUserId(principal.userId())) throw ApiException.conflict("PROFILE_EXISTS","Un profil existe déjà pour cet étudiant.");
        Student s=new Student(); s.setUserId(principal.userId()); s.setFirstName(request.firstName().trim());s.setLastName(request.lastName().trim());
        s.setEmail(principal.email());s.setBirthDate(request.birthDate());s.setPhone(request.phone());s.setAddress(request.address());
        String suffix=UUID.randomUUID().toString().replace("-","").substring(0,8).toUpperCase(Locale.ROOT);
        s.setMatricule("ETU-"+LocalDateTime.now().getYear()+"-"+suffix);
        Student saved=students.save(s); audit(principal.userId(),"PROFILE_CREATED",saved.getId(),"Profil étudiant créé");
        return StudentResponse.from(saved);
    }
    @Transactional(readOnly=true)
    public StudentResponse getMyProfile(AppPrincipal principal){return StudentResponse.from(findByUserId(principal.userId()));}
    @Transactional(readOnly=true)
    public StudentResponse getProfile(UUID userId,AppPrincipal principal){
        if(!principal.userId().equals(userId) && !principal.isStaff()) throw ApiException.forbidden("Vous ne pouvez consulter que votre propre profil.");
        return StudentResponse.from(findByUserId(userId));
    }
    @Transactional
    public DocumentResponse upload(DocumentType type,org.springframework.web.multipart.MultipartFile file,AppPrincipal principal) throws IOException {
        Student student=findByUserId(principal.userId());
        DocumentStorageService.StoredFile stored=storage.store(student.getId(),file);
        try {
            StudentDocument doc=new StudentDocument();doc.setStudent(student);doc.setDocType(type);doc.setOriginalFilename(stored.originalFilename());
            doc.setMimeType(stored.mimeType());doc.setSizeBytes(stored.sizeBytes());doc.setStoragePath(stored.storagePath());
            doc.setComplianceStatus(ComplianceStatus.EN_ATTENTE);
            StudentDocument saved=documents.save(doc);audit(principal.userId(),"DOCUMENT_UPLOADED",saved.getId(),"Type="+type);
            return DocumentResponse.from(saved);
        } catch(RuntimeException ex){storage.deleteQuietly(stored.storagePath());throw ex;}
    }
    @Transactional(readOnly=true)
    public List<DocumentResponse> listDocuments(UUID userId,AppPrincipal principal){
        if(!principal.userId().equals(userId) && !principal.isStaff()) throw ApiException.forbidden("Vous ne pouvez consulter que vos propres pièces justificatives.");
        findByUserId(userId);
        return documents.findByStudent_UserIdOrderByUploadedAtDesc(userId).stream().map(DocumentResponse::from).toList();
    }
    @Transactional(readOnly=true)
    public DownloadedDocument download(UUID documentId,AppPrincipal principal) throws IOException {
        StudentDocument doc=documents.findById(documentId).orElseThrow(()->ApiException.notFound("Pièce justificative introuvable."));
        if(!principal.userId().equals(doc.getStudent().getUserId()) && !principal.isStaff()) throw ApiException.forbidden("Téléchargement interdit : cette pièce ne vous appartient pas.");
        Path path=storage.resolveForDownload(doc.getStudent().getId(),doc.getStoragePath());
        return new DownloadedDocument(path,doc.getOriginalFilename(),doc.getMimeType());
    }
    @Transactional
    public DocumentResponse review(UUID documentId,ReviewRequest request,AppPrincipal principal){
        if(!principal.hasRole("ROLE_INSCRIPTION_AGENT") && !principal.hasRole("ROLE_ADMIN")) throw ApiException.forbidden("Seul un agent des inscriptions ou un administrateur peut vérifier une pièce.");
        StudentDocument doc=documents.findById(documentId).orElseThrow(()->ApiException.notFound("Pièce justificative introuvable."));
        if(request.status()==ComplianceStatus.EN_ATTENTE) throw ApiException.badRequest("INVALID_REVIEW_STATUS","La décision doit être CONFORME ou NON_CONFORME.");
        if(request.status()==ComplianceStatus.NON_CONFORME && (request.reason()==null || request.reason().isBlank()))
            throw ApiException.unprocessable("REJECTION_REASON_REQUIRED","Un motif est obligatoire pour une pièce non conforme.");
        doc.setComplianceStatus(request.status());doc.setRejectionReason(request.status()==ComplianceStatus.NON_CONFORME?request.reason().trim():null);
        doc.setVerifiedBy(principal.userId());doc.setVerifiedAt(LocalDateTime.now());
        StudentDocument saved=documents.save(doc);
        audit(principal.userId(),"DOCUMENT_REVIEWED",saved.getId(),"status="+request.status()+"; reason="+request.reason());
        if(request.status()==ComplianceStatus.NON_CONFORME){
            notifications.notifyStudent(doc.getStudent().getUserId(),doc.getStudent().getEmail(),"DOCUMENT_NON_CONFORME",
                    "Pièce justificative non conforme",doc.getDocType()+" : "+request.reason(),MDC.get("correlationId"));
        }
        return DocumentResponse.from(saved);
    }
    @Transactional(readOnly=true)
    public DossierSummaryResponse dossierSummary(UUID userId,String presentedToken){
        if(presentedToken==null || !MessageDigest.isEqual(internalToken.getBytes(java.nio.charset.StandardCharsets.UTF_8),presentedToken.getBytes(java.nio.charset.StandardCharsets.UTF_8)))
            throw new ApiException(HttpStatus.FORBIDDEN,"INTERNAL_ACCESS_DENIED","Jeton interne invalide.");
        Student s=findByUserId(userId);
        List<StudentDocument> docs=documents.findByStudent_UserIdOrderByUploadedAtDesc(userId);
        List<String> missing=DocumentCompliance.missingTypes(docs);
        return new DossierSummaryResponse(s.getId(),s.getUserId(),s.getMatricule(),s.getFirstName()+" "+s.getLastName(),s.getEmail(),missing,missing.isEmpty());
    }
    private Student findByUserId(UUID userId){return students.findByUserId(userId).orElseThrow(()->ApiException.notFound("Profil étudiant introuvable."));}
    private void audit(UUID actor,String action,UUID target,String details){audits.save(new AuditLog(actor,action,target,details,MDC.get("correlationId")));}
    public record DownloadedDocument(Path path,String filename,String mimeType){}
}
