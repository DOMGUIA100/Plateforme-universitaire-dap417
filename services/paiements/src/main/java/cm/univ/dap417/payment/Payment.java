// Déclare le package unique du service de paiement
package cm.univ.dap417.payment;

// Importe les annotations JPA pour mapper la classe vers une table SQL
import jakarta.persistence.*;
// Importe les annotations Lombok pour générer getters, setters, constructeurs et builder
import lombok.*;
// Importe BigDecimal pour stocker les montants avec précision décimale
import java.math.BigDecimal;
// Importe Instant pour enregistrer les horodatages précis (création et mise à jour)
import java.time.Instant;

// Indique que cette classe est une entité persistée en base de données
@Entity
// Nomme la table SQL "payments" et ajoute une contrainte d'unicité sur (student_id, payment_ref)
@Table(
        // Nom de la table en base
        name = "payments",
        // Empêche deux paiements avec le même paymentRef pour le même étudiant
        uniqueConstraints = @UniqueConstraint(
                // Nom de la contrainte unique en base
                name = "uk_payment_student_ref",
                // Colonnes concernées par l'unicité
                columnNames = {"student_id", "payment_ref"}
        )
)
// Génère automatiquement tous les getters via Lombok
@Getter
// Génère automatiquement tous les setters via Lombok
@Setter
// Génère un constructeur vide (obligatoire pour JPA)
@NoArgsConstructor
// Génère un constructeur avec tous les attributs
@AllArgsConstructor
// Génère le pattern Builder pour instancier Payment proprement
@Builder
// Déclare la classe entité Payment
public class Payment {

    // Identifiant technique unique en base (clé primaire)
    @Id
    // Auto-incrément géré par la base de données
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    // Champ ID
    private Long id;

    // Colonne non nulle liée à l'inscription universitaire
    @Column(name = "enrollment_id", nullable = false)
    // Identifiant de l'inscription
    private Long enrollmentId;

    // Colonne non nulle liée à l'étudiant payeur
    @Column(name = "student_id", nullable = false)
    // Identifiant de l'étudiant (issu de l'en-tête X-User-Id)
    private Long studentId;

    // Colonne non nulle avec 12 chiffres max dont 2 décimales
    @Column(name = "amount", nullable = false, precision = 12, scale = 2)
    // Montant du paiement
    private BigDecimal amount;

    // Enregistre l'enum PaymentChannel sous forme de texte ("MOBILE_MONEY", etc.)
    @Enumerated(EnumType.STRING)
    // Colonne non nulle de 30 caractères max
    @Column(name = "channel", nullable = false, length = 30)
    // Canal de paiement utilisé
    private PaymentChannel channel;

    // Enregistre l'enum PaymentStatus sous forme de texte ("EN_ATTENTE", "CONFIRME", etc.)
    @Enumerated(EnumType.STRING)
    // Colonne non nulle de 20 caractères max
    @Column(name = "status", nullable = false, length = 20)
    // Statut courant du paiement
    private PaymentStatus status;

    // Colonne non nulle de 100 caractères max pour la clé d'idempotence fournie par le client
    @Column(name = "payment_ref", nullable = false, length = 100)
    // Référence de paiement fournie lors de la création
    private String paymentRef;

    // Colonne non nulle et non modifiable après création
    @Column(name = "created_at", nullable = false, updatable = false)
    // Date/heure de création
    private Instant createdAt;

    // Colonne de date/heure de dernière modification
    @Column(name = "updated_at", nullable = false)
    // Date/heure de mise à jour
    private Instant updatedAt;

    // Exécutée automatiquement juste avant l'insertion (INSERT) en base
    @PrePersist
    // Méthode callback JPA
    protected void onCreate() {
        // Capture l'instant présent
        Instant now = Instant.now();
        // Initialise createdAt si absent
        if (this.createdAt == null) {
            // Affecte la date de création
            this.createdAt = now;
        }
        // Initialise updatedAt à la création
        this.updatedAt = now;
        // Par défaut, un paiement créé est EN_ATTENTE (ou CONFIRME selon la règle voulue ; ici EN_ATTENTE)
        if (this.status == null) {
            // Affecte le statut initial conforme au contrat
            this.status = PaymentStatus.EN_ATTENTE;
        }
    }

    // Exécutée automatiquement juste avant une mise à jour (UPDATE) en base
    @PreUpdate
    // Méthode callback JPA
    protected void onUpdate() {
        // Met à jour la date de modification avec l'instant actuel
        this.updatedAt = Instant.now();
    }
}