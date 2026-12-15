package cm.univ.resultats;

import cm.univ.resultats.domain.ResultStatus;
import cm.univ.resultats.repository.ResultPublicationRepository;
import cm.univ.resultats.repository.ResultRepository;
import cm.univ.resultats.common.ApiException;
import cm.univ.resultats.service.NotificationClient;
import cm.univ.resultats.service.StudentDirectory;
import cm.univ.resultats.service.ResultsPublished;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import java.nio.charset.StandardCharsets;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/** Résultats de bout en bout dans le service : routes HTTP, droits, PostgreSQL réel (Flyway V1 à V3). */
@SpringBootTest
@AutoConfigureMockMvc
@Testcontainers(disabledWithoutDocker = true)
class ResultFlowTest {
    @Container
    static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:16")
            .withDatabaseName("university_test").withUsername("test").withPassword("test");

    @DynamicPropertySource
    static void properties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", () -> POSTGRES.getJdbcUrl()
                + (POSTGRES.getJdbcUrl().contains("?") ? "&" : "?") + "currentSchema=schema_results");
        registry.add("spring.datasource.username", POSTGRES::getUsername);
        registry.add("spring.datasource.password", POSTGRES::getPassword);
        registry.add("spring.flyway.create-schemas", () -> "true");
    }

    final UUID amina = UUID.fromString("5b1e8c62-3f4a-4d2b-9c1e-7a6b5c4d3e2f");
    final UUID other = UUID.fromString("1c2d3e4f-5a6b-4c7d-8e9f-0a1b2c3d4e5f");
    final UUID agent = UUID.fromString("7e6d5c4b-3a29-4180-9f7e-6d5c4b3a2918");

    @Autowired MockMvc mvc;
    @Autowired ObjectMapper mapper;
    @Autowired ResultRepository results;
    @Autowired ResultPublicationRepository publications;
    @MockitoBean JwtDecoder jwtDecoder;
    @MockitoBean NotificationClient notifications;
    @MockitoBean StudentDirectory directory;

    @BeforeEach
    void clean() {
        publications.deleteAll();
        results.deleteAll();
        when(directory.exists(any())).thenReturn(true);
    }

    @Test
    void notesAreOnlyRecordedForStudentsKnownToTheStudentService() throws Exception {
        UUID unknown = UUID.randomUUID();
        when(directory.exists(unknown)).thenReturn(false);
        draft(unknown, "INF301", "12", "S1").andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.title").value("UNKNOWN_STUDENT"));

        UUID known = UUID.randomUUID();
        String csv = "studentUserId;academicYear;semester;ueCode;ueTitle;credits;grade\n"
                + unknown + ";2026-2027;S1;INF301;Réseaux;6;12\n"
                + known + ";2026-2027;S1;INF301;Réseaux;6;14\n"
                + unknown + ";2026-2027;S1;INF302;Systèmes;6;11\n";
        JsonNode report = json(mvc.perform(as(multipart("/api/results/import")
                        .file(new org.springframework.mock.web.MockMultipartFile("file", "notes.csv", "text/csv",
                                csv.getBytes(StandardCharsets.UTF_8))), agent, "ACADEMIC_AGENT"))
                .andExpect(status().isCreated()));
        assertThat(report.get("imported").asInt()).isEqualTo(1);
        assertThat(report.get("errors").get(0).get("message").asText()).contains("Aucun dossier étudiant");
        // Une vérification pour la saisie, une seule pour les deux lignes de l'import (mémorisée).
        verify(directory, times(2)).exists(unknown);

        when(directory.exists(known)).thenThrow(ApiException.unavailable("Étudiants injoignable."));
        draft(known, "INF303", "15", "S1").andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.title").value("DEPENDENCY_UNAVAILABLE"));
    }

    private MockHttpServletRequestBuilder as(MockHttpServletRequestBuilder request, UUID user, String role) {
        String token = "jwt-" + user + "-" + role;
        Jwt jwt = Jwt.withTokenValue(token).header("alg", "RS256").subject(user.toString())
                .claim("role", role).claim("email", role.toLowerCase() + "@univ.test").build();
        when(jwtDecoder.decode(token)).thenReturn(jwt);
        return request.header("Authorization", "Bearer " + token);
    }

    private ResultActions draft(UUID student, String ue, String grade, String semester) throws Exception {
        return mvc.perform(as(post("/api/results"), agent, "ACADEMIC_AGENT").contentType(MediaType.APPLICATION_JSON)
                .content("{\"studentUserId\":\"" + student + "\",\"academicYear\":\"2026-2027\",\"semester\":\"" + semester
                        + "\",\"ueCode\":\"" + ue + "\",\"ueTitle\":\"UE " + ue + "\",\"credits\":6,\"grade\":" + grade + "}"));
    }

    private ResultActions publish(String body) throws Exception {
        return mvc.perform(as(patch("/api/results/publication"), agent, "ACADEMIC_AGENT")
                .contentType(MediaType.APPLICATION_JSON).content(body));
    }

    private JsonNode json(ResultActions result) throws Exception {
        return mapper.readTree(result.andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8));
    }

    @Test
    void draftIsInvisibleToTheStudentUntilPublishedThenFrozen() throws Exception {
        JsonNode created = json(draft(amina, "INF411", "14.5", "S1").andExpect(status().isCreated()));
        assertThat(created.get("status").asText()).isEqualTo("BROUILLON");
        assertThat(created.get("grade").decimalValue()).isEqualByComparingTo("14.5");
        assertThat(created.get("publishedAt").isNull()).isTrue();

        // Nouvelle saisie : le brouillon est remplacé, pas dupliqué.
        JsonNode replaced = json(draft(amina, "inf411", "15.25", "S1").andExpect(status().isCreated()));
        assertThat(replaced.get("id").asText()).isEqualTo(created.get("id").asText());
        assertThat(replaced.get("ueCode").asText()).isEqualTo("INF411");
        assertThat(results.count()).isEqualTo(1);

        // RG4 : rien de visible pour l'étudiant ; l'agent voit le brouillon.
        mvc.perform(as(get("/api/results/my"), amina, "STUDENT")).andExpect(status().isOk())
                .andExpect(content().json("[]"));
        mvc.perform(as(get("/api/results/student/" + amina), agent, "ACADEMIC_AGENT"))
                .andExpect(status().isOk()).andExpect(jsonPath("$[0].status").value("BROUILLON"));

        JsonNode report = json(publish("{\"academicYear\":\"2026-2027\",\"semester\":\"S1\"}").andExpect(status().isOk()));
        assertThat(report.get("published").asInt()).isEqualTo(1);

        JsonNode mine = json(mvc.perform(as(get("/api/results/my"), amina, "STUDENT")).andExpect(status().isOk()));
        assertThat(mine).hasSize(1);
        assertThat(mine.get(0).get("status").asText()).isEqualTo("VALIDE");
        assertThat(mine.get(0).get("grade").decimalValue()).isEqualByComparingTo("15.25");
        assertThat(mine.get(0).get("publishedAt").isNull()).isFalse();

        // Une note publiée ne se modifie plus.
        draft(amina, "INF411", "18", "S1").andExpect(status().isConflict())
                .andExpect(jsonPath("$.title").value("RESULT_ALREADY_PUBLISHED"));
        assertThat(publications.count()).isEqualTo(1);
    }

    @Test
    void publicationIsLimitedToTheRequestedUesAndNotifiesEachStudentOnce() throws Exception {
        draft(amina, "INF411", "14.5", "S1").andExpect(status().isCreated());
        draft(amina, "DAP417", "16", "S1").andExpect(status().isCreated());
        draft(amina, "MAT401", "9", "S1").andExpect(status().isCreated());
        draft(other, "INF411", "12", "S1").andExpect(status().isCreated());
        draft(amina, "INF421", "13", "S2").andExpect(status().isCreated());

        JsonNode report = json(publish("{\"academicYear\":\"2026-2027\",\"semester\":\"S1\",\"ueCodes\":[\"INF411\",\"dap417\"]}")
                .andExpect(status().isOk()));
        assertThat(report.get("published").asInt()).isEqualTo(3);
        assertThat(report.get("semester").asText()).isEqualTo("S1");

        ArgumentCaptor<ResultsPublished> event = ArgumentCaptor.forClass(ResultsPublished.class);
        verify(notifications, timeout(2000)).afterCommit(event.capture());
        assertThat(event.getValue().countByStudent()).containsEntry(amina, 2).containsEntry(other, 1).hasSize(2);

        JsonNode mine = json(mvc.perform(as(get("/api/results/my?academicYear=2026-2027&semester=S1"), amina, "STUDENT")));
        assertThat(mine).extracting(n -> n.get("ueCode").asText()).containsExactly("DAP417", "INF411");

        // Rien de nouveau à publier : 0, et aucune notification de plus.
        JsonNode again = json(publish("{\"academicYear\":\"2026-2027\",\"semester\":\"S1\",\"ueCodes\":[\"INF411\"]}"));
        assertThat(again.get("published").asInt()).isZero();
        verify(notifications, times(1)).afterCommit(any());

        assertThat(results.findAll()).filteredOn(r -> r.getStatus() == ResultStatus.BROUILLON).hasSize(2);
    }

    @Test
    void csvImportKeepsValidLinesAndReportsInvalidOnes() throws Exception {
        draft(amina, "PUB100", "10", "S1").andExpect(status().isCreated());
        publish("{\"academicYear\":\"2026-2027\",\"semester\":\"S1\"}").andExpect(status().isOk());

        String csv = "﻿studentUserId;academicYear;semester;ueCode;ueTitle;credits;grade\n"
                + amina + ";2026-2027;S1;INF411;Architecture orientée services;6;14,5\n"
                + amina + ";2026-2027;S1;DAP417;Méthodes avancées;6;16\n"
                + "\n"
                + other + ";2026-2027;S1;INF411;Architecture orientée services;6;21\n"
                + "pas-un-uuid;2026-2027;S1;INF411;Architecture;6;12\n"
                + amina + ";2026-2027;S1;INF411;Doublon;6;11\n"
                + amina + ";2026-2027;S1;PUB100;Déjà publiée;6;11\n"
                + other + ";2026/2027;S3;INF411;Architecture;6;12\n"
                + other + ";2026-2027;S2;INF421\n";
        MockMultipartFile file = new MockMultipartFile("file", "notes.csv", "text/csv", csv.getBytes(StandardCharsets.UTF_8));
        JsonNode report = json(mvc.perform(as(multipart("/api/results/import").file(file), agent, "ACADEMIC_AGENT"))
                .andExpect(status().isCreated()));
        assertThat(report.get("imported").asInt()).isEqualTo(2);
        assertThat(report.get("rejected").asInt()).isEqualTo(6);
        assertThat(report.get("errors")).extracting(n -> n.get("line").asInt()).containsExactly(5, 6, 7, 8, 9, 10);
        assertThat(report.get("errors").get(0).get("message").asText()).isEqualTo("La note doit être comprise entre 0 et 20.");
        assertThat(report.get("errors").get(2).get("message").asText()).contains("ligne 2");
        assertThat(report.get("errors").get(3).get("message").asText()).contains("déjà publiée");
        assertThat(report.get("errors").get(4).get("message").asText()).contains("S1 ou S2");
        assertThat(report.get("errors").get(5).get("message").asText()).contains("7 colonnes");
        assertThat(results.count()).isEqualTo(3);
    }

    @Test
    void csvImportRefusesAWrongHeaderAWrongTypeAndAnEmptyFile() throws Exception {
        MockMultipartFile wrongHeader = new MockMultipartFile("file", "notes.csv", "text/csv",
                "etudiant;annee;note\n".getBytes(StandardCharsets.UTF_8));
        mvc.perform(as(multipart("/api/results/import").file(wrongHeader), agent, "ACADEMIC_AGENT"))
                .andExpect(status().isUnprocessableEntity()).andExpect(jsonPath("$.title").value("INVALID_CSV"));

        MockMultipartFile empty = new MockMultipartFile("file", "notes.csv", "text/csv", new byte[0]);
        mvc.perform(as(multipart("/api/results/import").file(empty), agent, "ACADEMIC_AGENT"))
                .andExpect(status().isUnprocessableEntity());

        MockMultipartFile pdf = new MockMultipartFile("file", "notes.pdf", "application/pdf", new byte[]{37, 80, 68, 70});
        mvc.perform(as(multipart("/api/results/import").file(pdf), agent, "ACADEMIC_AGENT"))
                .andExpect(status().isUnsupportedMediaType());

        MockMultipartFile latin1 = new MockMultipartFile("file", "notes.csv", "text/csv",
                ("studentUserId;academicYear;semester;ueCode;ueTitle;credits;grade\n" + amina
                        + ";2026-2027;S1;INF411;Méthodes;6;12\n").getBytes(StandardCharsets.ISO_8859_1));
        mvc.perform(as(multipart("/api/results/import").file(latin1), agent, "ACADEMIC_AGENT"))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.detail").value(org.hamcrest.Matchers.containsString("UTF-8")));
        assertThat(results.count()).isZero();
    }

    @Test
    void rolesAreEnforced() throws Exception {
        mvc.perform(get("/api/results/my")).andExpect(status().isUnauthorized());
        mvc.perform(as(get("/api/results/my"), agent, "ACADEMIC_AGENT")).andExpect(status().isForbidden());
        mvc.perform(as(get("/api/results/student/" + amina), amina, "STUDENT")).andExpect(status().isForbidden());
        mvc.perform(as(get("/api/results/student/" + amina), UUID.randomUUID(), "ADMIN")).andExpect(status().isOk());
        mvc.perform(as(post("/api/results"), amina, "STUDENT").contentType(MediaType.APPLICATION_JSON)
                .content("{\"studentUserId\":\"" + amina + "\",\"academicYear\":\"2026-2027\",\"semester\":\"S1\","
                        + "\"ueCode\":\"INF411\",\"ueTitle\":\"UE\",\"credits\":6,\"grade\":20}"))
                .andExpect(status().isForbidden());
        mvc.perform(as(patch("/api/results/publication"), UUID.randomUUID(), "FINANCE_AGENT")
                .contentType(MediaType.APPLICATION_JSON).content("{\"academicYear\":\"2026-2027\",\"semester\":\"S1\"}"))
                .andExpect(status().isForbidden());
        assertThat(results.count()).isZero();
    }

    @Test
    void invalidInputsAreRejectedWithFieldErrors() throws Exception {
        draft(amina, "INF411", "20.001", "S1").andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.errors[0].field").value("grade"));
        draft(amina, "INF411", "-1", "S1").andExpect(status().isUnprocessableEntity());
        draft(amina, "INF411", "12", "S3").andExpect(status().isBadRequest());
        mvc.perform(as(post("/api/results"), agent, "ACADEMIC_AGENT").contentType(MediaType.APPLICATION_JSON)
                .content("{\"studentUserId\":\"" + amina + "\",\"academicYear\":\"2026\",\"semester\":\"S1\","
                        + "\"ueCode\":\"\",\"ueTitle\":\"UE\",\"credits\":31,\"grade\":12}"))
                .andExpect(status().isUnprocessableEntity()).andExpect(jsonPath("$.errors.length()").value(3));
        mvc.perform(as(get("/api/results/my?academicYear=2026"), amina, "STUDENT"))
                .andExpect(status().isUnprocessableEntity());
        publish("{\"academicYear\":\"2026-2027\"}").andExpect(status().isUnprocessableEntity());
        assertThat(results.count()).isZero();
    }
}
