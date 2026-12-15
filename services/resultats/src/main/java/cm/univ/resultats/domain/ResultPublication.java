package cm.univ.resultats.domain;

import jakarta.persistence.*;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.UUID;

/** Trace d'une publication (RG5) : qui a publié quoi, et quand. */
@Entity
@Table(name = "result_publications")
public class ResultPublication {
    @Id private UUID id;
    @Column(name = "academic_year", nullable = false, length = 9) private String academicYear;
    @Enumerated(EnumType.STRING) @Column(nullable = false, length = 2) private Semester semester;
    @Column(name = "ue_codes", length = 2000) private String ueCodes;
    @Column(name = "published_count", nullable = false) private int publishedCount;
    @Column(name = "published_by", nullable = false) private UUID publishedBy;
    @Column(name = "published_at", nullable = false) private Instant publishedAt;

    protected ResultPublication() { }

    public ResultPublication(String academicYear, Semester semester, String ueCodes, int publishedCount,
                             UUID publishedBy, Instant publishedAt) {
        this.id = UUID.randomUUID();
        this.academicYear = academicYear;
        this.semester = semester;
        this.ueCodes = ueCodes;
        this.publishedCount = publishedCount;
        this.publishedBy = publishedBy;
        this.publishedAt = publishedAt.truncatedTo(ChronoUnit.MICROS);
    }

    public UUID getId() { return id; }
    public String getAcademicYear() { return academicYear; }
    public Semester getSemester() { return semester; }
    public String getUeCodes() { return ueCodes; }
    public int getPublishedCount() { return publishedCount; }
    public UUID getPublishedBy() { return publishedBy; }
    public Instant getPublishedAt() { return publishedAt; }
}
