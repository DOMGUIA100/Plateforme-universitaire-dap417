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
import java.time.Instant;
import java.util.*;

@Service
public class StudentService {
    private final StudentRepository students; private final StudentDocumentRepository documents;
    private final AuditLogRepository audits; private final DocumentStorageService storage;
    private final org.springframework.context.ApplicationEventPublisher events; private final String internalToken;
    public StudentService(StudentRepository students,StudentDocumentRepository documents,AuditLogRepository audits,
                          DocumentStorageService storage,org.springframework.context.ApplicationEventPublisher events,
                          @Value("${security.internal-token:dev-internal-token-change-me-32chars}") String internalToken){
        this.students=students;this.documents=documents;this.audits=audits;this.storage=storage;this.events=events;this.internalToken=internalToken;
    }
    @Transactional
    public StudentResponse createProfile(ProfileRequest request,AppPrincipal principal){
        requireStudent(principal);
        if(students.existsByUserId(principal.userId())) throw ApiException.conflict("PROFILE_EXISTS","Un profil existe déjà pour cet étudiant.");
        Student s=new Student(); s.setUserId(principal.userId()); s.setFirstName(request.firstName().trim());s.setLastName(request.lastName().trim());
        s.setEmail(principal.email());s.setBirthDate(request.birthDate());s.setPhone(request.phone());s.setAddress(request.address());
        String suffix=UUID.randomUUID().toString().replace("-","").substring(0,8).toUpperCase(Locale.ROOT);
        s.setMatricule("ETU-"+java.time.Year.now(java.time.ZoneOffset.UTC).getValue()+"-"+suffix);
        Student saved=students.save(s); audit(principal.userId(),"PROFILE_CREATED",saved.getId(),"Profil étudiant créé");
        return StudentResponse.from(saved);
    }
    /** Téléphone et adresse modifiables par l'étudiant ; une valeur vide les efface. */
    @Transactional
    public StudentResponse updateContact(ContactUpdateRequest request, AppPrincipal principal) {
        requireStudent(principal);
        Student student = findByUserId(principal.userId());
        student.setPhone(blankToNull(request.phone()));
        student.setAddress(blankToNull(request.address()));
        Student saved = students.save(student);
        audit(principal.userId(), "PROFILE_CONTACT_UPDATED", saved.getId(), "Coordonnées modifiées par l'étudiant");
        return StudentResponse.from(saved);
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }

    @Transactional(readOnly=true)
    public StudentResponse getMyProfile(AppPrincipal principal){requireStudent(principal);return StudentResponse.from(findByUserId(principal.userId()));}
    /**
     * Recherche d'un étudiant par matricule ou par nom (personnel des inscriptions, de la scolarité, administrateur) :
     * évite de recopier un identifiant technique. Au moins 2 caractères ; 10 résultats au plus.
     */
    @Transactional(readOnly=true)
    public List<StudentSummary> search(String query,AppPrincipal principal){
        if(principal==null || !(principal.isStaff() || principal.hasRole("ROLE_ACADEMIC_AGENT")))
            throw ApiException.forbidden("La recherche d'étudiants est réservée au personnel des inscriptions et de la scolarité.");
        String q=query==null?"":query.strip().toLowerCase(java.util.Locale.ROOT);
        if(q.length()<2)
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY,"VALIDATION_ERROR","Saisissez au moins 2 caractères du matricule ou du nom.");
        if(q.length()>100) q=q.substring(0,100);
        String escaped=q.replace("\\","\\\\").replace("%","\\%").replace("_","\\_");
        return students.search("%"+escaped+"%",org.springframework.data.domain.PageRequest.of(0,10)).stream().map(StudentSummary::from).toList();
    }
    @Transactional(readOnly=true)
    public StudentResponse getProfile(UUID userId,AppPrincipal principal){
        if(!principal.userId().equals(userId) && !principal.isStaff()) throw ApiException.forbidden("Vous ne pouvez consulter que votre propre profil.");
        return StudentResponse.from(findByUserId(userId));
    }
    @Transactional
    public DocumentResponse upload(DocumentType type,org.springframework.web.multipart.MultipartFile file,AppPrincipal principal) throws IOException {
        requireStudent(principal);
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
        if(request.status()==ComplianceStatus.EN_ATTENTE) throw ApiException.unprocessable("INVALID_REVIEW_STATUS","La décision doit être CONFORME ou NON_CONFORME.");
        if(request.status()==ComplianceStatus.NON_CONFORME && (request.reason()==null || request.reason().isBlank()))
            throw ApiException.unprocessable("REJECTION_REASON_REQUIRED","Un motif est obligatoire pour une pièce non conforme.");
        doc.setComplianceStatus(request.status());doc.setRejectionReason(request.status()==ComplianceStatus.NON_CONFORME?request.reason().trim():null);
        doc.setVerifiedBy(principal.userId());doc.setVerifiedAt(Instant.now());
        StudentDocument saved=documents.save(doc);
        audit(principal.userId(),"DOCUMENT_REVIEWED",saved.getId(),"status="+request.status()+"; reason="+request.reason());
        String label = DocumentCompliance.label(doc.getDocType());
        boolean refused = request.status() == ComplianceStatus.NON_CONFORME;
        events.publishEvent(new StudentNotificationRequested(
                doc.getStudent().getUserId(), doc.getStudent().getEmail(), "DOCUMENT_REVIEWED",
                refused ? "Pièce refusée : " + label : "Pièce acceptée : " + label,
                refused
                        ? "Motif : " + saved.getRejectionReason() + ". Déposez un nouveau fichier depuis « Mon dossier » ou « Mes pièces », puis soumettez à nouveau votre dossier."
                        : "Votre " + label + " a été vérifié et accepté.",
                MDC.get("correlationId")));
        events.publishEvent(new DocumentReviewed(doc.getStudent().getUserId(), doc.getDocType().name(),
                request.status().name(), saved.getRejectionReason(), principal.userId(), MDC.get("correlationId")));
        return DocumentResponse.from(saved);
    }
    @Transactional(readOnly=true)
    public DossierSummaryResponse dossierSummary(UUID userId,String presentedToken){
        if(presentedToken==null || !MessageDigest.isEqual(internalToken.getBytes(java.nio.charset.StandardCharsets.UTF_8),presentedToken.getBytes(java.nio.charset.StandardCharsets.UTF_8)))
            throw new ApiException(HttpStatus.FORBIDDEN,"INTERNAL_ACCESS_DENIED","Jeton interne invalide.");
        Student s=findByUserId(userId);
        List<StudentDocument> docs=documents.findByStudent_UserIdOrderByUploadedAtDesc(userId);
        List<String> missing=DocumentCompliance.missingTypes(docs);
        return new DossierSummaryResponse(s.getId(),s.getUserId(),s.getMatricule(),s.getFirstName()+" "+s.getLastName(),s.getEmail(),missing,DocumentCompliance.allCompliant(docs));
    }
    private void requireStudent(AppPrincipal principal){
        if(principal == null || !principal.hasRole("ROLE_STUDENT"))
            throw ApiException.forbidden("Cette opération est réservée à l'étudiant connecté.");
    }
    private Student findByUserId(UUID userId){return students.findByUserId(userId).orElseThrow(()->ApiException.notFound("Profil étudiant introuvable."));}
    private void audit(UUID actor,String action,UUID target,String details){audits.save(new AuditLog(actor,action,target,details,MDC.get("correlationId")));}
    public record DownloadedDocument(Path path,String filename,String mimeType){}
}
