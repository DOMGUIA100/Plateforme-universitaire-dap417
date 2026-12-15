package cm.univ.dap417.notification.domain;

import jakarta.persistence.*;

import java.time.Instant;
import java.util.Arrays;
import java.util.EnumSet;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

/** Amélioration 23 : e-mails facultatifs choisis par un utilisateur. */
@Entity
@Table(name = "email_preferences")
public class EmailPreference {
    @Id @Column(name = "user_id") private UUID userId;
    @Column(name = "email_events", nullable = false, length = 500) private String emailEvents;
    @Column(name = "updated_at", nullable = false) private Instant updatedAt;

    protected EmailPreference() { }

    public EmailPreference(UUID userId) { this.userId = userId; this.emailEvents = ""; }

    public UUID getUserId() { return userId; }

    public Set<EventType> getEmailEvents() {
        EnumSet<EventType> events = EnumSet.noneOf(EventType.class);
        Arrays.stream(emailEvents.split(",")).map(String::strip).filter(v -> !v.isEmpty())
                .forEach(v -> events.add(EventType.valueOf(v)));
        return events;
    }

    public void setEmailEvents(Set<EventType> events, Instant now) {
        this.emailEvents = events.stream().map(Enum::name).sorted().collect(Collectors.joining(","));
        this.updatedAt = now;
    }

    public Instant getUpdatedAt() { return updatedAt; }
}
