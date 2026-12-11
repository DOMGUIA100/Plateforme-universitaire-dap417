package cm.univ.resultats.repository;

import cm.univ.resultats.entity.Result;
import cm.univ.resultats.enums.ResultStatus;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase;
import org.springframework.test.context.ActiveProfiles;

import java.math.BigDecimal;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

@DataJpaTest
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@ActiveProfiles("test")
class ResultRepositoryIntegrationTest {

    @Autowired
    private ResultRepository resultRepository;

    private UUID studentId;

    @BeforeEach
    void setUp() {
        resultRepository.deleteAll();
        studentId = UUID.randomUUID();
    }

    @Test
    void shouldPersistAndRetrieveResultFromPostgreSQL() {
        Result result = createResult(studentId, "INF301");

        Result saved = resultRepository.saveAndFlush(result);

        assertThat(saved.getId()).isNotNull();
        assertThat(saved.getCreatedAt()).isNotNull();

        Result retrieved = resultRepository.findById(saved.getId()).orElseThrow();

        assertThat(retrieved.getStudentUserId()).isEqualTo(studentId);
        assertThat(retrieved.getMatricule()).isEqualTo("TEST001");
        assertThat(retrieved.getCourseCode()).isEqualTo("INF301");
        assertThat(retrieved.getScore()).isEqualByComparingTo("15.50");
        assertThat(retrieved.getStatus()).isEqualTo(ResultStatus.BROUILLON);
    }

    @Test
    void shouldFindResultsByStudentAndAcademicPeriod() {
        resultRepository.saveAndFlush(createResult(studentId, "INF301"));
        resultRepository.saveAndFlush(createResult(studentId, "INF302"));

        assertThat(resultRepository
                .findByStudentUserIdAndAcademicYearAndSemester(
                        studentId, "2026-2027", (short) 1))
                .hasSize(2);
    }

    @Test
    void shouldFilterResultsByPublicationStatus() {
        Result draft = createResult(studentId, "INF301");
        resultRepository.saveAndFlush(draft);

        Result published = createResult(studentId, "INF302");
        published.setStatus(ResultStatus.VALIDE);
        published.setValidatedBy(UUID.randomUUID());
        published.setValidatedAt(java.time.LocalDateTime.now());
        resultRepository.saveAndFlush(published);

        assertThat(resultRepository
                .findByStudentUserIdAndStatus(studentId, ResultStatus.BROUILLON))
                .hasSize(1);

        assertThat(resultRepository
                .findByStudentUserIdAndStatus(studentId, ResultStatus.VALIDE))
                .hasSize(1);
    }

    @Test
    void shouldDetectDuplicateResultForSameCourseAndPeriod() {
        resultRepository.saveAndFlush(createResult(studentId, "INF301"));

        assertThat(resultRepository
                .existsByStudentUserIdAndAcademicYearAndSemesterAndCourseCode(
                        studentId, "2026-2027", (short) 1, "INF301"))
                .isTrue();

        assertThat(resultRepository
                .existsByStudentUserIdAndAcademicYearAndSemesterAndCourseCode(
                        studentId, "2026-2027", (short) 1, "INF302"))
                .isFalse();
    }

    private Result createResult(UUID studentId, String courseCode) {
        Result result = new Result();
        result.setStudentUserId(studentId);
        result.setMatricule("TEST001");
        result.setAcademicYear("2026-2027");
        result.setSemester((short) 1);
        result.setCourseCode(courseCode);
        result.setCourseTitle("Cours de test");
        result.setCredits((short) 4);
        result.setScore(new BigDecimal("15.50"));
        result.setStatus(ResultStatus.BROUILLON);
        return result;
    }
}
