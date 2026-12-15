package cm.univ.resultats.domain;

import jakarta.persistence.*;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.UUID;

/** Note d'un étudiant pour une UE d'un semestre : brouillon invisible pour l'étudiant, puis publiée (RG4). */
@Entity
@Table(name = "results")
public class Result {
    @Id private UUID id;
    @Column(name = "student_user_id", nullable = false) private UUID studentUserId;
    @Column(name = "academic_year", nullable = false, length = 9) private String academicYear;
    @Enumerated(EnumType.STRING) @Column(nullable = false, length = 2) private Semester semester;
    @Column(name = "ue_code", nullable = false, length = 20) private String ueCode;
    @Column(name = "ue_title", nullable = false, length = 200) private String ueTitle;
    @Column(nullable = false) private short credits;
    @Column(nullable = false, precision = 4, scale = 2) private BigDecimal grade;
    @Enumerated(EnumType.STRING) @Column(nullable = false, length = 10) private ResultStatus status;
    @Column(name = "entered_by", nullable = false) private UUID enteredBy;
    @Column(name = "published_by") private UUID publishedBy;
    @Column(name = "published_at") private Instant publishedAt;
    @Column(name = "created_at", nullable = false) private Instant createdAt;
    @Column(name = "updated_at", nullable = false) private Instant updatedAt;

    protected Result() { }

    public Result(UUID studentUserId, String academicYear, Semester semester, String ueCode) {
        this.id = UUID.randomUUID();
        this.studentUserId = studentUserId;
        this.academicYear = academicYear;
        this.semester = semester;
        this.ueCode = ueCode;
        this.status = ResultStatus.BROUILLON;
    }

    /** Saisie ou nouvelle saisie du brouillon ; une note publiée ne change plus (vérifié par le service). */
    public void draft(String ueTitle, int credits, BigDecimal grade, UUID agentId) {
        if (status != ResultStatus.BROUILLON) throw new IllegalStateException("Note déjà publiée");
        this.ueTitle = ueTitle;
        this.credits = (short) credits;
        this.grade = grade.setScale(2, RoundingMode.UNNECESSARY);
        this.enteredBy = agentId;
    }

    public void publish(UUID agentId, Instant at) {
        if (status != ResultStatus.BROUILLON) throw new IllegalStateException("Note déjà publiée");
        this.status = ResultStatus.VALIDE;
        this.publishedBy = agentId;
        this.publishedAt = at.truncatedTo(ChronoUnit.MICROS);
    }

    @PrePersist
    void onCreate() {
        createdAt = Instant.now().truncatedTo(ChronoUnit.MICROS);
        updatedAt = createdAt;
    }

    @PreUpdate
    void onUpdate() { updatedAt = Instant.now().truncatedTo(ChronoUnit.MICROS); }

    public UUID getId() { return id; }
    public UUID getStudentUserId() { return studentUserId; }
    public String getAcademicYear() { return academicYear; }
    public Semester getSemester() { return semester; }
    public String getUeCode() { return ueCode; }
    public String getUeTitle() { return ueTitle; }
    public int getCredits() { return credits; }
    public BigDecimal getGrade() { return grade; }
    public ResultStatus getStatus() { return status; }
    public UUID getEnteredBy() { return enteredBy; }
    public UUID getPublishedBy() { return publishedBy; }
    public Instant getPublishedAt() { return publishedAt; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
}
