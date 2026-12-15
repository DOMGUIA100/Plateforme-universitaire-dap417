package cm.univ.dap417.notification.service;

import cm.univ.dap417.notification.common.ApiException;
import cm.univ.dap417.notification.common.AppPrincipal;
import cm.univ.dap417.notification.domain.DeliveryStatus;
import cm.univ.dap417.notification.dto.NotificationRequest;
import cm.univ.dap417.notification.repository.NotificationRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mail.MailSendException;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.mockito.ArgumentCaptor;

import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

/** Enregistrement, lecture (RG3), e-mails des événements importants (amélioration 17) et file de reprise (scénario 5). */
@SpringBootTest(properties = "notifications.dispatch.enabled=false")
@Testcontainers(disabledWithoutDocker = true)
class NotificationDeliveryTest {
    @Container
    static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:16")
            .withDatabaseName("university_test").withUsername("test").withPassword("test");

    @DynamicPropertySource
    static void databaseProperties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", () -> POSTGRES.getJdbcUrl() + "?currentSchema=schema_notifications");
        registry.add("spring.datasource.username", POSTGRES::getUsername);
        registry.add("spring.datasource.password", POSTGRES::getPassword);
        registry.add("spring.flyway.create-schemas", () -> "true");
    }

    @Autowired NotificationService service;
    @Autowired DeliveryService delivery;
    @Autowired NotificationRepository notifications;
    @Autowired JdbcTemplate jdbc;
    @MockitoBean JavaMailSender mail;

    private final UUID studentId = UUID.fromString("00000000-0000-4000-8000-000000000001");
    private final AppPrincipal student = new AppPrincipal(studentId, "amina@univ.test", Set.of("ROLE_STUDENT"));
    private final AppPrincipal other = new AppPrincipal(UUID.randomUUID(), "autre@univ.test", Set.of("ROLE_STUDENT"));

    @BeforeEach
    void clean() {
        notifications.deleteAll();
        jdbc.update("delete from schema_notifications.email_preferences");
        reset(mail);
    }

    private NotificationRequest request(String event, String email, String channel) {
        return new NotificationRequest(studentId, email, "enrollment-service", event,
                "Inscription validée", "Votre inscription en Master 1 Informatique est validée.", channel);
    }

    private void makeDue() {
        jdbc.update("update schema_notifications.notifications set next_attempt_at = now() - interval '1 second' where delivery_status = 'A_ENVOYER'");
    }

    @Test
    void inAppNotificationIsListedCountedAndReadByItsOwnerOnly() {
        UUID id = service.accept(request("ENROLLMENT_SUBMITTED", "amina@univ.test", "IN_APP"));

        assertThat(notifications.findById(id).orElseThrow().getDeliveryStatus()).isEqualTo(DeliveryStatus.ENVOYE);
        assertThat(service.mine(false, 0, 20, student).getContent()).hasSize(1);
        assertThat(service.unreadCount(student).count()).isEqualTo(1);
        assertThat(service.mine(false, 0, 20, other).getContent()).isEmpty();
        assertThatThrownBy(() -> service.markRead(id, other)).isInstanceOf(ApiException.class)
                .hasMessageContaining("pas adressée");

        var read = service.markRead(id, student);
        var again = service.markRead(id, student);
        assertThat(read.read()).isTrue();
        assertThat(again.readAt()).isEqualTo(read.readAt());
        assertThat(service.unreadCount(student).count()).isZero();
        assertThat(service.mine(true, 0, 20, student).getContent()).isEmpty();
        assertThatThrownBy(() -> service.markRead(UUID.randomUUID(), student)).isInstanceOf(ApiException.class);
        // Événement courant, demandé en IN_APP : pas d'e-mail.
        assertThat(delivery.dispatchDue()).isZero();
        verifyNoInteractions(mail);
    }

    @Test
    void markAllReadOnlyTouchesTheCallersUnreadInAppNotifications() {
        UUID first = service.accept(request("ENROLLMENT_SUBMITTED", null, "IN_APP"));
        service.accept(request("DOCUMENT_REVIEWED", null, "IN_APP"));
        service.markRead(first, student);
        service.accept(request("DOCUMENT_REVIEWED", "amina@univ.test", "EMAIL"));
        service.accept(new NotificationRequest(other.userId(), null, "enrollment-service", "ENROLLMENT_SUBMITTED",
                "Autre", "Autre étudiant.", "IN_APP"));

        assertThat(service.markAllRead(student).count()).isEqualTo(1);
        assertThat(service.unreadCount(student).count()).isZero();
        assertThat(service.unreadCount(other).count()).isEqualTo(1);
        assertThat(service.markAllRead(student).count()).isZero();
        assertThat(service.mine(false, 0, 20, student).getContent()).allMatch(n -> n.read() && n.readAt() != null);
    }

    @Test
    void keyEventIsAlsoSentByEmailWithALinkToTheRightPage() {
        UUID id = service.accept(request("ENROLLMENT_VALIDATED", "amina@univ.test", "IN_APP"));
        assertThat(notifications.findById(id).orElseThrow().getDeliveryStatus()).isEqualTo(DeliveryStatus.A_ENVOYER);

        assertThat(delivery.dispatchDue()).isEqualTo(1);

        ArgumentCaptor<SimpleMailMessage> sent = ArgumentCaptor.forClass(SimpleMailMessage.class);
        verify(mail).send(sent.capture());
        assertThat(sent.getValue().getTo()).containsExactly("amina@univ.test");
        assertThat(sent.getValue().getSubject()).isEqualTo("Inscription validée");
        assertThat(sent.getValue().getText()).contains("Master 1 Informatique")
                .contains("Imprimer mon attestation : http://localhost:4200/etudiant/attestation");
        var stored = notifications.findById(id).orElseThrow();
        assertThat(stored.getDeliveryStatus()).isEqualTo(DeliveryStatus.ENVOYE);
        assertThat(stored.getAttempts()).isEqualTo(1);
        assertThat(stored.getSentAt()).isNotNull();
        // Déjà envoyé : un nouveau passage n'envoie rien.
        assertThat(delivery.dispatchDue()).isZero();
        assertThat(delivery.deliver(id)).isFalse();
        verify(mail, times(1)).send(any(SimpleMailMessage.class));
    }

    @Test
    void agentDigestIsEmailedWithALinkToTheQueueAndNoStudentSpace() {
        UUID id = service.accept(new NotificationRequest(UUID.randomUUID(), "agent.inscriptions@univ.test",
                "enrollment-service", "AGENT_DIGEST", "Demandes en attente",
                "3 demandes attendent depuis plus de 3 jours.", "IN_APP"));
        assertThat(notifications.findById(id).orElseThrow().getDeliveryStatus()).isEqualTo(DeliveryStatus.A_ENVOYER);

        assertThat(delivery.dispatchDue()).isEqualTo(1);

        ArgumentCaptor<SimpleMailMessage> sent = ArgumentCaptor.forClass(SimpleMailMessage.class);
        verify(mail).send(sent.capture());
        assertThat(sent.getValue().getText())
                .contains("Ouvrir la file des demandes : http://localhost:4200/agent/inscriptions")
                .doesNotContain("/etudiant/notifications");
    }

    @Autowired EmailPreferenceService preferences;

    @Test
    void preferencesKeepEssentialEmailsAndLetTheStudentChooseTheOthers() {
        var defaults = preferences.mine(student);
        assertThat(defaults.updatedAt()).isNull();
        assertThat(defaults.items()).filteredOn(i -> i.eventType().equals("ENROLLMENT_REJECTED"))
                .singleElement().satisfies(i -> assertThat(i.mandatory() && i.email()).isTrue());
        assertThat(defaults.items()).filteredOn(i -> i.eventType().equals("ENROLLMENT_MESSAGE"))
                .singleElement().satisfies(i -> assertThat(!i.mandatory() && i.email()).isTrue());
        assertThat(defaults.items()).filteredOn(i -> i.eventType().equals("DOCUMENT_REVIEWED"))
                .singleElement().satisfies(i -> assertThat(i.email()).isFalse());

        // Plus d'e-mail pour les messages de l'agent, un e-mail pour chaque pièce vérifiée ; « REJECTED » est ignoré.
        var saved = preferences.update(new cm.univ.dap417.notification.dto.EmailPreferencesRequest(
                java.util.List.of("DOCUMENT_REVIEWED", "ENROLLMENT_REJECTED")), student);
        assertThat(saved.updatedAt()).isNotNull();
        assertThat(preferences.mine(student).items()).filteredOn(i -> i.email())
                .extracting(i -> i.eventType()).containsExactlyInAnyOrder("ENROLLMENT_INCOMPLETE", "ENROLLMENT_VALIDATED",
                        "ENROLLMENT_REJECTED", "ENROLLMENT_REMINDER", "PAYMENT_FAILED", "DOCUMENT_REVIEWED");

        UUID message = service.accept(request("ENROLLMENT_MESSAGE", "amina@univ.test", "IN_APP"));
        UUID document = service.accept(request("DOCUMENT_REVIEWED", "amina@univ.test", "IN_APP"));
        UUID rejected = service.accept(request("ENROLLMENT_REJECTED", "amina@univ.test", "IN_APP"));
        assertThat(notifications.findById(message).orElseThrow().getDeliveryStatus()).isNotEqualTo(DeliveryStatus.A_ENVOYER);
        assertThat(notifications.findById(document).orElseThrow().getDeliveryStatus()).isEqualTo(DeliveryStatus.A_ENVOYER);
        assertThat(notifications.findById(rejected).orElseThrow().getDeliveryStatus()).isEqualTo(DeliveryStatus.A_ENVOYER);

        assertThatThrownBy(() -> preferences.update(new cm.univ.dap417.notification.dto.EmailPreferencesRequest(
                java.util.List.of("INCONNU")), student)).isInstanceOf(ApiException.class).hasMessageContaining("inconnu");
    }

    @Test
    void scenario5MailOutageIsRetriedThenAbandonedAfterFiveAttempts() {
        doThrow(new MailSendException("SMTP injoignable")).when(mail).send(any(SimpleMailMessage.class));
        UUID id = service.accept(request("ENROLLMENT_REJECTED", "amina@univ.test", "IN_APP"));

        assertThat(delivery.dispatchDue()).isZero();
        var afterFirst = notifications.findById(id).orElseThrow();
        assertThat(afterFirst.getDeliveryStatus()).isEqualTo(DeliveryStatus.A_ENVOYER);
        assertThat(afterFirst.getAttempts()).isEqualTo(1);
        assertThat(afterFirst.getLastError()).contains("SMTP injoignable");
        // Pas encore dû : le prochain essai est dans une minute.
        assertThat(delivery.dispatchDue()).isZero();
        assertThat(notifications.findById(id).orElseThrow().getAttempts()).isEqualTo(1);

        for (int attempt = 2; attempt <= 5; attempt++) {
            makeDue();
            delivery.dispatchDue();
        }
        var abandoned = notifications.findById(id).orElseThrow();
        assertThat(abandoned.getDeliveryStatus()).isEqualTo(DeliveryStatus.ECHEC);
        assertThat(abandoned.getAttempts()).isEqualTo(5);
        assertThat(abandoned.getNextAttemptAt()).isNull();
        makeDue();
        delivery.dispatchDue();
        verify(mail, times(5)).send(any(SimpleMailMessage.class));
        // La notification reste visible dans l'application malgré la panne de messagerie.
        assertThat(service.unreadCount(student).count()).isEqualTo(1);
    }

    @Test
    void mailServerBackOnlineDeliversOnTheNextAttempt() {
        doThrow(new MailSendException("SMTP injoignable")).doNothing().when(mail).send(any(SimpleMailMessage.class));
        UUID id = service.accept(request("ENROLLMENT_MESSAGE", "amina@univ.test", "IN_APP"));
        delivery.dispatchDue();
        makeDue();
        assertThat(delivery.dispatchDue()).isEqualTo(1);
        var stored = notifications.findById(id).orElseThrow();
        assertThat(stored.getDeliveryStatus()).isEqualTo(DeliveryStatus.ENVOYE);
        assertThat(stored.getAttempts()).isEqualTo(2);
        assertThat(stored.getLastError()).isNull();
    }

    @Test
    void emailOnlyNotificationsStayOutOfTheInboxAndNeedAnAddress() {
        UUID withoutAddress = service.accept(request("ENROLLMENT_VALIDATED", "", "EMAIL"));
        UUID withAddress = service.accept(request("DOCUMENT_REVIEWED", "amina@univ.test", "EMAIL"));
        UUID keyWithoutAddress = service.accept(request("ENROLLMENT_VALIDATED", null, "IN_APP"));

        assertThat(notifications.findById(withoutAddress).orElseThrow().getDeliveryStatus()).isEqualTo(DeliveryStatus.ECHEC);
        assertThat(notifications.findById(withAddress).orElseThrow().getDeliveryStatus()).isEqualTo(DeliveryStatus.A_ENVOYER);
        assertThat(notifications.findById(keyWithoutAddress).orElseThrow().getDeliveryStatus()).isEqualTo(DeliveryStatus.ENVOYE);
        assertThat(service.mine(false, 0, 20, student).getContent()).extracting(n -> n.id()).containsExactly(keyWithoutAddress);
        assertThat(service.unreadCount(student).count()).isEqualTo(1);
    }

    @Test
    void unknownEventTypeIsRejected() {
        assertThatThrownBy(() -> service.accept(request("PIZZA_DELIVERED", null, "IN_APP")))
                .isInstanceOf(ApiException.class).hasMessageContaining("inconnu");
        assertThat(notifications.count()).isZero();
    }
}
