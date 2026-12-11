package cm.univ.dap417.auth.user;

import jakarta.persistence.*;

import java.time.Instant;
import java.util.UUID;

/** Trace d'un changement de rôle (RG5) : qui, quand, avant, après, et la requête d'origine. */
@Entity
@Table(name = "role_changes")
public class RoleChange {

    @Id
    private UUID id;

    @Column(name = "user_id", nullable = false)
    private UUID userId;

    @Enumerated(EnumType.STRING)
    @Column(name = "old_role", nullable = false)
    private Role oldRole;

    @Enumerated(EnumType.STRING)
    @Column(name = "new_role", nullable = false)
    private Role newRole;

    @Column(name = "changed_by", nullable = false)
    private UUID changedBy;

    @Column(name = "changed_at", nullable = false)
    private Instant changedAt;

    @Column(name = "correlation_id")
    private String correlationId;

    protected RoleChange() {
        // JPA
    }

    public RoleChange(UUID userId, Role oldRole, Role newRole, UUID changedBy, Instant changedAt, String correlationId) {
        this.id = UUID.randomUUID();
        this.userId = userId;
        this.oldRole = oldRole;
        this.newRole = newRole;
        this.changedBy = changedBy;
        this.changedAt = changedAt;
        this.correlationId = correlationId;
    }

    public UUID getId() { return id; }
    public UUID getUserId() { return userId; }
    public Role getOldRole() { return oldRole; }
    public Role getNewRole() { return newRole; }
    public UUID getChangedBy() { return changedBy; }
    public Instant getChangedAt() { return changedAt; }
    public String getCorrelationId() { return correlationId; }
}
