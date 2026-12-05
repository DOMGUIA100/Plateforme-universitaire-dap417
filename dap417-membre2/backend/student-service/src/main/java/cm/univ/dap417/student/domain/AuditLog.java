package cm.univ.dap417.student.domain;

import jakarta.persistence.*;
import java.time.LocalDateTime;
import java.util.UUID;

@Entity @Table(name="audit_logs")
public class AuditLog {
    @Id @GeneratedValue(strategy=GenerationType.UUID) private UUID id;
    @Column(name="actor_user_id") private UUID actorUserId;
    @Column(nullable=false, length=100) private String action;
    @Column(name="target_id", nullable=false) private UUID targetId;
    @Column(columnDefinition="text") private String details;
    @Column(name="correlation_id", length=100) private String correlationId;
    @Column(name="created_at", nullable=false) private LocalDateTime createdAt;
    protected AuditLog() {}
    public AuditLog(UUID actorUserId,String action,UUID targetId,String details,String correlationId){this.actorUserId=actorUserId;this.action=action;this.targetId=targetId;this.details=details;this.correlationId=correlationId;this.createdAt=LocalDateTime.now();}
}
