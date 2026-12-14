package cm.univ.dap417.notification.repository;

import cm.univ.dap417.notification.domain.Channel;
import cm.univ.dap417.notification.domain.DeliveryStatus;
import cm.univ.dap417.notification.domain.Notification;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public interface NotificationRepository extends JpaRepository<Notification, UUID> {

    Page<Notification> findByRecipientUserIdAndChannelNot(UUID userId, Channel excluded, Pageable pageable);

    Page<Notification> findByRecipientUserIdAndChannelNotAndReadFalse(UUID userId, Channel excluded, Pageable pageable);

    long countByRecipientUserIdAndChannelNotAndReadFalse(UUID userId, Channel excluded);

    /** Amélioration 28 : « Tout marquer comme lu » ; renvoie le nombre de notifications marquées. */
    @Modifying
    @Query("update Notification n set n.read = true, n.readAt = :now where n.recipientUserId = :userId and n.read = false and n.channel <> :excluded")
    int markAllRead(@Param("userId") UUID userId, @Param("excluded") Channel excluded, @Param("now") Instant now);

    @Query("select n.id from Notification n where n.deliveryStatus = :status and n.nextAttemptAt <= :now order by n.nextAttemptAt")
    List<UUID> findDueIds(@Param("status") DeliveryStatus status, @Param("now") Instant now, Pageable pageable);

    /**
     * Réserve une notification pour un essai d'envoi (bail jusqu'à {@code lease}) : renvoie 1 si la réservation
     * a réussi, 0 si une autre instance ou un autre fil l'a déjà prise. Évite d'envoyer deux fois le même e-mail.
     */
    @Modifying
    @Query("update Notification n set n.nextAttemptAt = :lease where n.id = :id and n.deliveryStatus = :status and n.nextAttemptAt <= :now")
    int claim(@Param("id") UUID id, @Param("status") DeliveryStatus status, @Param("now") Instant now, @Param("lease") Instant lease);
}
