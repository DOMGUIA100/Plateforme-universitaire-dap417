package cm.univ.dap417.enrollment.domain;

import jakarta.persistence.*; import java.time.LocalDateTime; import java.util.UUID;
@Entity @Table(name="enrollment_history")
public class EnrollmentHistory {
    @Id @GeneratedValue(strategy=GenerationType.UUID) private UUID id;
    @Column(name="enrollment_id",nullable=false) private UUID enrollmentId;
    @Column(name="from_status",length=30) private String fromStatus;
    @Column(name="to_status",nullable=false,length=30) private String toStatus;
    @Column(name="actor_user_id") private UUID actorUserId;
    @Column(length=1000) private String comment;
    @Column(name="correlation_id",length=100) private String correlationId;
    @Column(name="created_at",nullable=false) private LocalDateTime createdAt;
    protected EnrollmentHistory(){}
    public EnrollmentHistory(UUID enrollmentId,String from,String to,UUID actor,String comment,String correlationId){this.enrollmentId=enrollmentId;this.fromStatus=from;this.toStatus=to;this.actorUserId=actor;this.comment=comment;this.correlationId=correlationId;this.createdAt=LocalDateTime.now();}
    public UUID getId(){return id;} public UUID getEnrollmentId(){return enrollmentId;} public String getFromStatus(){return fromStatus;}
    public String getToStatus(){return toStatus;} public UUID getActorUserId(){return actorUserId;} public String getComment(){return comment;}
    public String getCorrelationId(){return correlationId;} public LocalDateTime getCreatedAt(){return createdAt;}
}
