package cm.univ.dap417.enrollment.domain;

import jakarta.persistence.*; import java.time.Instant; import java.util.UUID;
@Entity @Table(name="enrollment_history")
public class EnrollmentHistory {
    @Id @GeneratedValue(strategy=GenerationType.UUID) private UUID id;
    @Column(name="enrollment_id",nullable=false) private UUID enrollmentId;
    @Column(name="from_status",length=30) private String fromStatus;
    @Column(name="to_status",nullable=false,length=30) private String toStatus;
    @Column(name="actor_user_id") private UUID actorUserId;
    @Column(length=1000) private String comment;
    @Column(name="correlation_id",length=100) private String correlationId;
    @Column(name="created_at",nullable=false) private Instant createdAt;
    @Column(nullable=false,length=20) private String kind = KIND_TRANSITION;
    public static final String KIND_TRANSITION = "TRANSITION";
    public static final String KIND_MESSAGE = "MESSAGE";
    public static final String KIND_REPLY = "REPLY";
    public static final String KIND_PAYMENT = "PAYMENT";
    protected EnrollmentHistory(){}
    public EnrollmentHistory(UUID enrollmentId,String from,String to,UUID actor,String comment,String correlationId){this.enrollmentId=enrollmentId;this.fromStatus=from;this.toStatus=to;this.actorUserId=actor;this.comment=comment;this.correlationId=correlationId;this.createdAt=Instant.now();}
    public UUID getId(){return id;} public UUID getEnrollmentId(){return enrollmentId;} public String getFromStatus(){return fromStatus;}
    public String getToStatus(){return toStatus;} public UUID getActorUserId(){return actorUserId;} public String getComment(){return comment;}
    /** Message libre de l'agent à l'étudiant : le statut ne change pas. */
    public static EnrollmentHistory message(UUID enrollmentId,String status,UUID actor,String text,String correlationId){EnrollmentHistory h=new EnrollmentHistory(enrollmentId,status,status,actor,text,correlationId);h.kind=KIND_MESSAGE;return h;}
    /** Amélioration 20 : réponse de l'étudiant à un message de l'agent (statut inchangé). */
    public static EnrollmentHistory reply(UUID enrollmentId,String status,UUID actor,String text,String correlationId){EnrollmentHistory h=new EnrollmentHistory(enrollmentId,status,status,actor,text,correlationId);h.kind=KIND_REPLY;return h;}
    /** Paiement confirmé signalé par le service Paiements (statut inchangé, aucun acteur humain). */
    public static EnrollmentHistory payment(UUID enrollmentId,String status,String text,String correlationId){EnrollmentHistory h=new EnrollmentHistory(enrollmentId,status,status,null,text,correlationId);h.kind=KIND_PAYMENT;return h;}
    public String getKind(){return kind;}
    public String getCorrelationId(){return correlationId;} public Instant getCreatedAt(){return createdAt;}
}
