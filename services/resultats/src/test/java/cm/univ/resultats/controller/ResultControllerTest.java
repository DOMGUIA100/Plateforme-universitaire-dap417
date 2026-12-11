
package cm.univ.resultats.controller;

import cm.univ.resultats.dto.CreateResultRequest;
import cm.univ.resultats.dto.PublishResultsRequest;
import cm.univ.resultats.dto.ResultResponse;
import cm.univ.resultats.enums.ResultStatus;
import cm.univ.resultats.service.ResultService;

import org.junit.jupiter.api.Test;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(ResultController.class)
class ResultControllerTest {

    private static final UUID STUDENT_ID =
            UUID.fromString("11111111-1111-1111-1111-111111111111");

    private static final UUID VALIDATOR_ID =
            UUID.fromString("22222222-2222-2222-2222-222222222222");

    @Autowired
    private MockMvc mockMvc;

    @MockBean
    private ResultService resultService;

    @Test
    void getMyResultsShouldReturnContentObject() throws Exception {

        when(resultService.getMyPublishedResults(
                STUDENT_ID, "2025-2026", (short) 1
        )).thenReturn(List.of());

        mockMvc.perform(get("/api/results/my")
                        .param("academicYear", "2025-2026")
                        .param("semester", "1")
                        .header("X-User-Id", STUDENT_ID.toString())
                        .accept(MediaType.APPLICATION_JSON))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content").isArray())
                .andExpect(jsonPath("$.content").isEmpty());
    }

    @Test
    void getMyResultsShouldReturnPublishedResultsInsideContent()
            throws Exception {

        ResultResponse result = new ResultResponse(
                1L,
                STUDENT_ID,
                "CM-2025-001",
                "2025-2026",
                (short) 1,
                "INF301",
                "Programmation Java",
                (short) 4,
                new BigDecimal("15.50"),
                ResultStatus.VALIDE,
                VALIDATOR_ID,
                LocalDateTime.of(2026, 12, 1, 10, 0),
                LocalDateTime.of(2026, 11, 20, 9, 0)
        );

        when(resultService.getMyPublishedResults(
                STUDENT_ID, "2025-2026", (short) 1
        )).thenReturn(List.of(result));

        mockMvc.perform(get("/api/results/my")
                        .param("academicYear", "2025-2026")
                        .param("semester", "1")
                        .header("X-User-Id", STUDENT_ID.toString())
                        .accept(MediaType.APPLICATION_JSON))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content").isArray())
                .andExpect(jsonPath("$.content.length()").value(1))
                .andExpect(jsonPath("$.content[0].courseCode").value("INF301"))
                .andExpect(jsonPath("$.content[0].score").value(15.50))
                .andExpect(jsonPath("$.content[0].status").value("VALIDE"));
    }

    @Test
    void createResultShouldReturnCreatedResult() throws Exception {

        ResultResponse result = new ResultResponse(
                1L,
                STUDENT_ID,
                "CM-2025-001",
                "2025-2026",
                (short) 1,
                "INF301",
                "Programmation Java",
                (short) 4,
                new BigDecimal("15.50"),
                ResultStatus.BROUILLON,
                null,
                null,
                LocalDateTime.of(2026, 12, 1, 10, 0)
        );

        when(resultService.createDraft(any(CreateResultRequest.class)))
                .thenReturn(result);

        String requestBody = """
                {
                    "studentUserId": "11111111-1111-1111-1111-111111111111",
                    "matricule": "CM-2025-001",
                    "academicYear": "2025-2026",
                    "semester": 1,
                    "courseCode": "INF301",
                    "courseTitle": "Programmation Java",
                    "credits": 4,
                    "score": 15.50
                }
                """;

        mockMvc.perform(post("/api/results")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(requestBody))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").value(1))
                .andExpect(jsonPath("$.courseCode").value("INF301"))
                .andExpect(jsonPath("$.score").value(15.50))
                .andExpect(jsonPath("$.status").value("BROUILLON"));
    }

    @Test
    void createResultShouldRejectInvalidRequest() throws Exception {

        String requestBody = """
                {
                    "studentUserId": "11111111-1111-1111-1111-111111111111",
                    "matricule": "",
                    "academicYear": "2025",
                    "semester": 5,
                    "courseCode": "",
                    "courseTitle": "",
                    "credits": 0,
                    "score": 25
                }
                """;

        mockMvc.perform(post("/api/results")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(requestBody))
                .andExpect(status().isBadRequest());
    }

    @Test
    void publishResultsShouldReturnPublishedResults() throws Exception {

        LocalDateTime publicationDate =
                LocalDateTime.of(2026, 12, 1, 12, 0);

        ResultResponse firstResult = new ResultResponse(
                1L,
                STUDENT_ID,
                "CM-2025-001",
                "2025-2026",
                (short) 1,
                "INF301",
                "Programmation Java",
                (short) 4,
                new BigDecimal("15.50"),
                ResultStatus.VALIDE,
                VALIDATOR_ID,
                publicationDate,
                LocalDateTime.of(2026, 12, 1, 10, 0)
        );

        ResultResponse secondResult = new ResultResponse(
                2L,
                STUDENT_ID,
                "CM-2025-001",
                "2025-2026",
                (short) 1,
                "INF302",
                "Bases de donnees",
                (short) 3,
                new BigDecimal("14.00"),
                ResultStatus.VALIDE,
                VALIDATOR_ID,
                publicationDate,
                LocalDateTime.of(2026, 12, 1, 10, 30)
        );

        when(resultService.publishResults(
                any(PublishResultsRequest.class),
                eq(VALIDATOR_ID)
        )).thenReturn(List.of(firstResult, secondResult));

        String requestBody = """
                {
                    "resultIds": [1, 2]
                }
                """;

        mockMvc.perform(patch("/api/results/publish")
                        .header("X-Validated-By", VALIDATOR_ID.toString())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(requestBody))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].status").value("VALIDE"))
                .andExpect(jsonPath("$[1].status").value("VALIDE"))
                .andExpect(jsonPath("$[0].validatedBy")
                        .value(VALIDATOR_ID.toString()));
    }

    @Test
    void publishResultsShouldRejectEmptyResultIds() throws Exception {

        String requestBody = """
                {
                    "resultIds": []
                }
                """;

        mockMvc.perform(patch("/api/results/publish")
                        .header("X-Validated-By", VALIDATOR_ID.toString())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(requestBody))
                .andExpect(status().isBadRequest());
    }
}
