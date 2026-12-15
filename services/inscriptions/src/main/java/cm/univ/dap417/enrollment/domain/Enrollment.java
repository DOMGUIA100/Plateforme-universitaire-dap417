package cm.univ.dap417.enrollment.domain;

import jakarta.persistence.*; import java.time.Instant; import java.util.UUID;
@Entity @Table(name="enrollments")
public class Enrollment {
    @Id @GeneratedValue(strategy=GenerationType.UUID) private UUID id;
    @Column(name="student_user_id",nullable=false) private UUID studentUserId;
    @Column(nullable=false,length=30) private String matricule;
    @ManyToOne(fetch=FetchType.LAZY,optional=false) @JoinColumn(name="formation_id",nullable=false) private Formation formation;
    @Column(name="academic_year",nullable=false,length=20) private String academicYear;
    @Enumerated(EnumType.STRING) @Column(nullable=false,length=30) private EnrollmentType type;
    @Enumerated(EnumType.STRING) @Column(nullable=false,length=30) private EnrollmentStatus status;
    @Column(name="payment_ref",length=80) private String paymentRef;
    @Column(name="rejection_reason",length=1000) private String rejectionReason;
    @Column(name="decided_by") private UUID decidedBy;
    @Column(name="decided_at") private Instant decidedAt;
    @Column(name="resubmitted_at") private Instant resubmittedAt;
    @Column(name="reviewer_id") private UUID reviewerId;
    @Column(name="reviewer_name",length=200) private String reviewerName;
    @Column(name="taken_at") private Instant takenAt;
    @Column(name="student_replied_at") private Instant studentRepliedAt;
    @Column(name="created_at",nullable=false) private Instant createdAt;
    @Column(name="updated_at",nullable=false) private Instant updatedAt;
    @Column(name="status_changed_at",nullable=false) private Instant statusChangedAt;
    @Column(name="incomplete_reminders",nullable=false) private short incompleteReminders;
    @Column(name="closing_reminder_sent",nullable=false) private boolean closingReminderSent;
    @PrePersist void create(){Instant now=Instant.now();createdAt=now;updatedAt=now;if(statusChangedAt==null)statusChangedAt=now.truncatedTo(java.time.temporal.ChronoUnit.MICROS);}
    @PreUpdate void update(){updatedAt=Instant.now();}
    public UUID getId(){return id;} public UUID getStudentUserId(){return studentUserId;} public void setStudentUserId(UUID v){studentUserId=v;}
    public String getMatricule(){return matricule;} public void setMatricule(String v){matricule=v;}
    public Formation getFormation(){return formation;} public void setFormation(Formation v){formation=v;}
    public String getAcademicYear(){return academicYear;} public void setAcademicYear(String v){academicYear=v;}
    public EnrollmentType getType(){return type;} public void setType(EnrollmentType v){type=v;}
    public EnrollmentStatus getStatus(){return status;} public void setStatus(EnrollmentStatus v){if(v!=status){statusChangedAt=Instant.now().truncatedTo(java.time.temporal.ChronoUnit.MICROS);incompleteReminders=0;}status=v;}
    /** Amélioration 21 : relances envoyées pour le dossier INCOMPLET actuel. */
    /** Amélioration 22 : relance « clôture dans 3 jours » envoyée. */
    public boolean isClosingReminderSent(){return closingReminderSent;} public void setClosingReminderSent(boolean v){closingReminderSent=v;}
    public int getIncompleteReminders(){return incompleteReminders;} public void setIncompleteReminders(int v){incompleteReminders=(short)v;}
    /** Entrée dans le statut actuel (updatedAt bouge à chaque enregistrement). */
    public Instant getStatusChangedAt(){return statusChangedAt;}
    public String getPaymentRef(){return paymentRef;} public void setPaymentRef(String v){paymentRef=v;}
    public String getRejectionReason(){return rejectionReason;} public void setRejectionReason(String v){rejectionReason=v;}
    public UUID getDecidedBy(){return decidedBy;} public void setDecidedBy(UUID v){decidedBy=v;}
    public Instant getDecidedAt(){return decidedAt;} public void setDecidedAt(Instant v){decidedAt=v;}
    public UUID getReviewerId(){return reviewerId;} public String getReviewerName(){return reviewerName;} public Instant getTakenAt(){return takenAt;}
    /** Amélioration 24 : agent qui a pris la demande en charge. */
    public void assignReviewer(UUID id,String name,Instant at){reviewerId=id;reviewerName=name;takenAt=at;}
    /** Amélioration 20 : réponse de l'étudiant pas encore traitée par l'agent (null sinon). */
    public Instant getStudentRepliedAt(){return studentRepliedAt;} public void setStudentRepliedAt(Instant v){studentRepliedAt=v;}
    public Instant getResubmittedAt(){return resubmittedAt;} public void setResubmittedAt(Instant v){resubmittedAt=v;}
    public Instant getCreatedAt(){return createdAt;} public Instant getUpdatedAt(){return updatedAt;}
}
