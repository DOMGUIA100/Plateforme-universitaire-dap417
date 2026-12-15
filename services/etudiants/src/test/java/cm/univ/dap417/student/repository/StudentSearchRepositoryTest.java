package cm.univ.dap417.student.repository;

import cm.univ.dap417.student.domain.Student;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.data.domain.PageRequest;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/** La requête de recherche sur un vrai PostgreSQL (Flyway) : JPQL valide, casse ignorée, jokers neutralisés. */
@DataJpaTest
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@Testcontainers(disabledWithoutDocker = true)
class StudentSearchRepositoryTest {
    @Container
    static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:16")
            .withDatabaseName("university_test").withUsername("test").withPassword("test");

    @DynamicPropertySource
    static void properties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", () -> POSTGRES.getJdbcUrl()
                + (POSTGRES.getJdbcUrl().contains("?") ? "&" : "?") + "currentSchema=schema_students");
        registry.add("spring.datasource.username", POSTGRES::getUsername);
        registry.add("spring.datasource.password", POSTGRES::getPassword);
        registry.add("spring.flyway.create-schemas", () -> "true");
    }

    @Autowired StudentRepository students;

    @BeforeEach
    void seed() {
        students.deleteAll();
        save("ETU-2026-AB12C345", "Amina", "MANGA");
        save("ETU-2026-ZZ99Y888", "Paul", "ESSOMBA");
        save("ETU-2026-50PCT001", "Awa", "NJOYA_50%");
    }

    private void save(String matricule, String first, String last) {
        Student s = new Student();
        s.setUserId(UUID.randomUUID());
        s.setMatricule(matricule);
        s.setFirstName(first);
        s.setLastName(last);
        s.setEmail(first.toLowerCase() + "@univ.test");
        students.save(s);
    }

    private java.util.List<String> find(String pattern) {
        return students.search(pattern, PageRequest.of(0, 10)).stream().map(Student::getMatricule).toList();
    }

    @Test
    void findsByMatriculeNameOrFullNameIgnoringCase() {
        assertThat(find("%ab12%")).containsExactly("ETU-2026-AB12C345");
        assertThat(find("%essomba%")).containsExactly("ETU-2026-ZZ99Y888");
        assertThat(find("%amina manga%")).containsExactly("ETU-2026-AB12C345");
        assertThat(find("%manga amina%")).containsExactly("ETU-2026-AB12C345");
        assertThat(find("%etu-2026%")).hasSize(3);
    }

    @Test
    void escapedWildcardsAreMatchedLiterally() {
        assertThat(find("%\\_50\\%%")).containsExactly("ETU-2026-50PCT001");
        assertThat(find("%\\%%")).containsExactly("ETU-2026-50PCT001");
    }
}
