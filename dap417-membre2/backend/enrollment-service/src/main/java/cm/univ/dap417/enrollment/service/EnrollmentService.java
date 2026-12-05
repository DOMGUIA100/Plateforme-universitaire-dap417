package cm.univ.dap417.enrollment.service;

import cm.univ.dap417.enrollment.client.*; import cm.univ.dap417.enrollment.common.*;
import cm.univ.dap417.enrollment.domain.*; import cm.univ.dap417.enrollment.dto.*; import cm.univ.dap417.enrollment.repository.*;
import org.slf4j.MDC; import org.springframework.data.domain.*; import org.springframework.http.HttpStatus; import org.springframework.stereotype.Service; import org.springframework.transaction.annotation.Transactional;
import java.time.LocalDateTime; import java.util.UUID;

@Service
public class EnrollmentService {
    private final EnrollmentRepository enrollments; private final FormationRepository formations; private final EnrollmentHistoryRepository history;
    private final StudentClient students; private final PaymentClient payments; private final EnrollmentNotificationClient notifications;
    public EnrollmentService(EnrollmentRepository enrollments,FormationRepository formations,EnrollmentHistoryRepository history,
      StudentClient students,PaymentClient payments,EnrollmentNotificationClient notifications){this.enrollments=enrollments;this.formations=formations;this.history=history;this.students=students;this.payments=payments;this.notifications=notifications;}

    @Transactional
    public EnrollmentResponse submit(EnrollmentSubmitRequest request,AppPrincipal principal){
        if(enrollments.existsByStudentUserIdAndAcademicYearAndStatusNot(principal.userId(),request.academicYear(),EnrollmentStatus.REJETE))
            throw ApiException.conflict("ACTIVE_ENROLLMENT_EXISTS","Une demande active existe déjà pour cette année académique.");
        Formation formation=formations.findById(request.formationId()).filter(Formation::isActive)
                .orElseThrow(()->ApiException.notFound("Formation introuvable ou inactive."));
        DossierSummary dossier=students.getDossierSummary(principal.userId(),MDC.get("correlationId"));
        Enrollment e=new Enrollment();e.setStudentUserId(principal.userId());e.setMatricule(dossier.matricule());e.setFormation(formation);
        e.setAcademicYear(request.academicYear());e.setType(request.type());
        e.setStatus(dossier.allDocsCompliant()?EnrollmentStatus.SOUMIS:EnrollmentStatus.INCOMPLET);
        Enrollment saved=enrollments.saveAndFlush(e);
        addHistory(saved,null,saved.getStatus(),principal.userId(),dossier.allDocsCompliant()?"Demande soumise":"Dossier incomplet : "+String.join(", ",dossier.missingDocs()));
        notifyStatus(saved,dossier.email());
        return EnrollmentResponse.from(saved);
    }

    @Transactional
    public EnrollmentResponse takeForReview(UUID id,AppPrincipal principal){
        requireAgent(principal);Enrollment e=find(id);ensureNotFinal(e);
        if(e.getStatus()!=EnrollmentStatus.SOUMIS) throw ApiException.conflict("INVALID_STATE","Seules les demandes SOUMIS peuvent être prises en charge.");
        transition(e,EnrollmentStatus.EN_COURS_VERIFICATION,principal.userId(),"Dossier pris en charge par l'agent.");
        notifyStatus(e,null);return EnrollmentResponse.from(e);
    }

    @Transactional(noRollbackFor=ApiException.class)
    public EnrollmentResponse decide(UUID id,DecisionRequest request,AppPrincipal principal){
        requireAgent(principal);Enrollment e=find(id);ensureNotFinal(e);
        String decision=request.decision().trim().toUpperCase();
        if("VALIDER".equals(decision)) return validate(e,principal);
        if("REJETER".equals(decision)) return reject(e,request.reason(),principal);
        throw ApiException.badRequest("INVALID_DECISION","La décision doit être VALIDER ou REJETER.");
    }

    private EnrollmentResponse validate(Enrollment e,AppPrincipal principal){
        if(e.getStatus()==EnrollmentStatus.INCOMPLET) throw ApiException.unprocessable("INCOMPLETE_DOSSIER","Un dossier INCOMPLET ne peut pas être validé. Demandez à l'étudiant de déposer les pièces manquantes.");
        DossierSummary dossier=students.getDossierSummary(e.getStudentUserId(),MDC.get("correlationId"));
        if(!dossier.allDocsCompliant()){
            if(e.getStatus()!=EnrollmentStatus.INCOMPLET) transition(e,EnrollmentStatus.INCOMPLET,principal.userId(),"Pièces manquantes/non conformes : "+String.join(", ",dossier.missingDocs()));
            notifyStatus(e,dossier.email());
            throw ApiException.unprocessable("INCOMPLETE_DOSSIER","Dossier incomplet : "+String.join(", ",dossier.missingDocs()));
        }
        PaymentInfo payment;
        try{payment=payments.getPaymentByEnrollment(e.getId(),MDC.get("correlationId"));}
        catch(ApiException ex){
            if(ex.getStatus()==HttpStatus.SERVICE_UNAVAILABLE && e.getStatus()!=EnrollmentStatus.A_VERIFIER)
                transition(e,EnrollmentStatus.A_VERIFIER,principal.userId(),"Service Paiements indisponible : validation différée.");
            notifyStatus(e,dossier.email());
            throw ex;
        }
        if(payment==null||!"CONFIRME".equalsIgnoreCase(payment.status()))
            throw ApiException.conflict("PAYMENT_NOT_CONFIRMED","La validation est impossible tant que le paiement associé n'est pas CONFIRME.");
        e.setPaymentRef(payment.paymentRef());e.setDecidedBy(principal.userId());e.setDecidedAt(LocalDateTime.now());
        transition(e,EnrollmentStatus.VALIDE,principal.userId(),"Inscription validée après vérification du paiement CONFIRME.");
        notifyStatus(e,dossier.email());return EnrollmentResponse.from(e);
    }

    private EnrollmentResponse reject(Enrollment e,String reason,AppPrincipal principal){
        if(reason==null||reason.isBlank()) throw ApiException.unprocessable("REJECTION_REASON_REQUIRED","Un motif obligatoire doit accompagner le rejet.");
        PaymentInfo payment=payments.getPaymentByEnrollment(e.getId(),MDC.get("correlationId"));
        boolean paid=payment!=null&&"CONFIRME".equalsIgnoreCase(payment.status());
        if(paid)e.setPaymentRef(payment.paymentRef());
        e.setRejectionReason(reason.trim());e.setDecidedBy(principal.userId());e.setDecidedAt(LocalDateTime.now());
        transition(e,EnrollmentStatus.REJETE,principal.userId(),paid?"Rejet après paiement confirmé : remboursement hors périmètre, alerte financière émise.":"Demande rejetée : "+reason.trim());
        DossierSummary dossier=null;try{dossier=students.getDossierSummary(e.getStudentUserId(),MDC.get("correlationId"));}catch(ApiException ignored){}
        notifyStatus(e,dossier==null?null:dossier.email());
        if(paid){
            payments.flagRejectedEnrollment(e.getId(),MDC.get("correlationId"));
            notifications.notifyFinance("Inscription "+e.getId()+" rejetée alors que le paiement "+payment.paymentRef()+" est CONFIRME. Aucun remboursement automatique n'est effectué dans le périmètre du prototype.",MDC.get("correlationId"));
        }
        return EnrollmentResponse.from(e);
    }

    @Transactional
    public EnrollmentResponse resubmit(UUID id,AppPrincipal principal){
        Enrollment e=find(id);if(!e.getStudentUserId().equals(principal.userId()))throw ApiException.forbidden("Cette inscription ne vous appartient pas.");
        if(e.getStatus()!=EnrollmentStatus.INCOMPLET)throw ApiException.conflict("INVALID_STATE","Seul un dossier INCOMPLET peut être soumis à nouveau.");
        DossierSummary dossier=students.getDossierSummary(principal.userId(),MDC.get("correlationId"));
        if(!dossier.allDocsCompliant())throw ApiException.unprocessable("INCOMPLETE_DOSSIER","Pièces toujours manquantes : "+String.join(", ",dossier.missingDocs()));
        e.setMatricule(dossier.matricule());transition(e,EnrollmentStatus.SOUMIS,principal.userId(),"Dossier complété et soumis à nouveau.");
        notifyStatus(e,dossier.email());return EnrollmentResponse.from(e);
    }

    @Transactional(readOnly=true)
    public Page<EnrollmentResponse> myEnrollments(AppPrincipal principal,Pageable pageable){
        return enrollments.findByStudentUserIdOrderByCreatedAtDesc(principal.userId(),safePage(pageable)).map(EnrollmentResponse::from);
    }
    @Transactional(readOnly=true)
    public EnrollmentResponse getById(UUID id,AppPrincipal principal){Enrollment e=find(id);if(!e.getStudentUserId().equals(principal.userId())&&!principal.isStaff())throw ApiException.forbidden("Vous ne pouvez consulter que votre propre dossier.");return EnrollmentResponse.from(e);}
    @Transactional(readOnly=true)
    public java.util.List<EnrollmentHistoryResponse> history(UUID id,AppPrincipal principal){
        Enrollment e=find(id);
        if(!e.getStudentUserId().equals(principal.userId())&&!principal.isStaff()) throw ApiException.forbidden("Vous ne pouvez consulter que l'historique de votre propre dossier.");
        return history.findByEnrollmentIdOrderByCreatedAtAsc(id).stream().map(EnrollmentHistoryResponse::from).toList();
    }

    @Transactional(readOnly=true)
    public Page<EnrollmentResponse> list(EnrollmentStatus status,Pageable pageable,AppPrincipal principal){
        requireAgent(principal);Pageable safe=safePage(pageable);
        return (status==null?enrollments.findAllByOrderByCreatedAtDesc(safe):enrollments.findByStatusOrderByCreatedAtDesc(status,safe)).map(EnrollmentResponse::from);
    }
    @Transactional(readOnly=true)
    public java.util.List<FormationResponse> formations(){return formations.findByActiveTrueOrderByCodeAsc().stream().map(FormationResponse::from).toList();}

    private Enrollment find(UUID id){return enrollments.findById(id).orElseThrow(()->ApiException.notFound("Demande d'inscription introuvable."));}
    private void ensureNotFinal(Enrollment e){if(e.getStatus().isFinal())throw ApiException.conflict("FINAL_STATE","Une demande déjà VALIDE ou REJETE ne peut plus être modifiée.");}
    private void requireAgent(AppPrincipal p){if(!p.hasRole("ROLE_INSCRIPTION_AGENT")&&!p.hasRole("ROLE_ADMIN"))throw ApiException.forbidden("Action réservée à l'agent des inscriptions ou à l'administrateur.");}
    private void transition(Enrollment e,EnrollmentStatus next,UUID actor,String comment){
        EnrollmentStatus previous=e.getStatus();
        if(previous!=null&&!previous.canTransitionTo(next))throw ApiException.conflict("INVALID_TRANSITION","Transition interdite : "+previous+" vers "+next+".");
        e.setStatus(next);enrollments.save(e);addHistory(e,previous,next,actor,comment);
    }
    private void addHistory(Enrollment e,EnrollmentStatus from,EnrollmentStatus to,UUID actor,String comment){history.save(new EnrollmentHistory(e.getId(),from==null?null:from.name(),to.name(),actor,comment,MDC.get("correlationId")));}
    private void notifyStatus(Enrollment e,String email){notifications.notifyStudent(e.getStudentUserId(),email,"ENROLLMENT_"+e.getStatus().name(),"Mise à jour de votre inscription", "Votre demande "+e.getId()+" est maintenant au statut "+e.getStatus()+".",MDC.get("correlationId"));}
    private Pageable safePage(Pageable pageable){int size=Math.min(Math.max(pageable.getPageSize(),1),100);return PageRequest.of(Math.max(pageable.getPageNumber(),0),size,Sort.by(Sort.Direction.DESC,"createdAt"));}
}
