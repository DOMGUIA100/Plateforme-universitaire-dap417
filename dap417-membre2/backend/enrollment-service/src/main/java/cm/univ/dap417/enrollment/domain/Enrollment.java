package cm.univ.dap417.enrollment.domain;

import jakarta.persistence.*; import java.time.LocalDateTime; import java.util.UUID;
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
    @Column(name="decided_at") private LocalDateTime decidedAt;
    @Column(name="created_at",nullable=false) private LocalDateTime createdAt;
    @Column(name="updated_at",nullable=false) private LocalDateTime updatedAt;
    @PrePersist void create(){LocalDateTime now=LocalDateTime.now();createdAt=now;updatedAt=now;}
    @PreUpdate void update(){updatedAt=LocalDateTime.now();}
    public UUID getId(){return id;} public UUID getStudentUserId(){return studentUserId;} public void setStudentUserId(UUID v){studentUserId=v;}
    public String getMatricule(){return matricule;} public void setMatricule(String v){matricule=v;}
    public Formation getFormation(){return formation;} public void setFormation(Formation v){formation=v;}
    public String getAcademicYear(){return academicYear;} public void setAcademicYear(String v){academicYear=v;}
    public EnrollmentType getType(){return type;} public void setType(EnrollmentType v){type=v;}
    public EnrollmentStatus getStatus(){return status;} public void setStatus(EnrollmentStatus v){status=v;}
    public String getPaymentRef(){return paymentRef;} public void setPaymentRef(String v){paymentRef=v;}
    public String getRejectionReason(){return rejectionReason;} public void setRejectionReason(String v){rejectionReason=v;}
    public UUID getDecidedBy(){return decidedBy;} public void setDecidedBy(UUID v){decidedBy=v;}
    public LocalDateTime getDecidedAt(){return decidedAt;} public void setDecidedAt(LocalDateTime v){decidedAt=v;}
    public LocalDateTime getCreatedAt(){return createdAt;} public LocalDateTime getUpdatedAt(){return updatedAt;}
}
