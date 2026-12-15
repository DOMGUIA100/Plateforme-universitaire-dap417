
package cm.univ.resultats.service;

import cm.univ.resultats.dto.CreateResultRequest;
import cm.univ.resultats.dto.PublishResultsRequest;
import cm.univ.resultats.dto.ResultResponse;
import cm.univ.resultats.entity.Result;
import cm.univ.resultats.enums.ResultStatus;
import cm.univ.resultats.repository.ResultRepository;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;

import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class ResultServiceTest {

    @Mock
    private ResultRepository resultRepository;

    @InjectMocks
    private ResultService resultService;

    private CreateResultRequest createRequest;

    private UUID studentUserId;
    private UUID validatedBy;

    @BeforeEach
    void setUp() {
        studentUserId = UUID.fromString(
                "11111111-1111-1111-1111-111111111111"
        );

        validatedBy = UUID.fromString(
                "99999999-9999-9999-9999-999999999999"
        );

        createRequest = new CreateResultRequest(
                studentUserId,
                "24A001",
                "2025-2026",
                (short) 1,
                "INF301",
                "Programmation Java",
                (short) 4,
                new BigDecimal("15.50")
        );
    }

    @Test
    void createDraftShouldSaveResultAsDraft() {
        when(resultRepository
                .existsByStudentUserIdAndAcademicYearAndSemesterAndCourseCode(
                        studentUserId, "2025-2026", (short) 1, "INF301"
                )).thenReturn(false);

        when(resultRepository.save(any(Result.class)))
                .thenAnswer(invocation -> {
                    Result result = invocation.getArgument(0);
                    result.setId(1L);
                    return result;
                });

        ResultResponse response = resultService.createDraft(createRequest);

        assertNotNull(response);
        assertEquals(1L, response.id());
        assertEquals(studentUserId, response.studentUserId());
        assertEquals(ResultStatus.BROUILLON, response.status());
        assertEquals(new BigDecimal("15.50"), response.score());

        verify(resultRepository).save(any(Result.class));
    }

    @Test
    void createDraftShouldRejectDuplicateResult() {
        when(resultRepository
                .existsByStudentUserIdAndAcademicYearAndSemesterAndCourseCode(
                        studentUserId, "2025-2026", (short) 1, "INF301"
                )).thenReturn(true);

        assertThrows(
                IllegalStateException.class,
                () -> resultService.createDraft(createRequest)
        );

        verify(resultRepository, never()).save(any(Result.class));
    }

    @Test
    void getMyPublishedResultsShouldReturnOnlyPublishedResults() {
        Result published = new Result();
        published.setId(1L);
        published.setStudentUserId(studentUserId);
        published.setMatricule("24A001");
        published.setAcademicYear("2025-2026");
        published.setSemester((short) 1);
        published.setCourseCode("INF301");
        published.setCourseTitle("Programmation Java");
        published.setCredits((short) 4);
        published.setScore(new BigDecimal("15.50"));
        published.setStatus(ResultStatus.VALIDE);

        when(resultRepository
                .findByStudentUserIdAndAcademicYearAndSemesterAndStatus(
                        studentUserId, "2025-2026", (short) 1, ResultStatus.VALIDE
                )).thenReturn(List.of(published));

        List<ResultResponse> responses =
                resultService.getMyPublishedResults(
                        studentUserId, "2025-2026", (short) 1
                );

        assertEquals(1, responses.size());
        assertEquals(ResultStatus.VALIDE, responses.get(0).status());
        assertEquals(studentUserId, responses.get(0).studentUserId());
    }

    @Test
    void getMyPublishedResultsShouldReturnEmptyListWhenNoPublishedResults() {
        when(resultRepository
                .findByStudentUserIdAndAcademicYearAndSemesterAndStatus(
                        studentUserId, "2025-2026", (short) 1, ResultStatus.VALIDE
                )).thenReturn(List.of());

        List<ResultResponse> responses =
                resultService.getMyPublishedResults(
                        studentUserId, "2025-2026", (short) 1
                );

        assertTrue(responses.isEmpty());
    }

    @Test
    void publishResultsShouldValidateDraftResults() {
        Result draft = new Result();
        draft.setId(1L);
        draft.setStudentUserId(studentUserId);
        draft.setMatricule("24A001");
        draft.setAcademicYear("2025-2026");
        draft.setSemester((short) 1);
        draft.setCourseCode("INF301");
        draft.setCourseTitle("Programmation Java");
        draft.setCredits((short) 4);
        draft.setScore(new BigDecimal("15.50"));
        draft.setStatus(ResultStatus.BROUILLON);

        when(resultRepository.findAllById(any()))
                .thenReturn(List.of(draft));

        when(resultRepository.saveAll(any()))
                .thenAnswer(invocation -> invocation.getArgument(0));

        PublishResultsRequest request =
                new PublishResultsRequest(List.of(1L));

        List<ResultResponse> responses =
                resultService.publishResults(request, validatedBy);

        assertEquals(1, responses.size());
        assertEquals(ResultStatus.VALIDE, responses.get(0).status());
        assertEquals(validatedBy, responses.get(0).validatedBy());
        assertNotNull(responses.get(0).validatedAt());

        verify(resultRepository).saveAll(any());
    }

    @Test
    void publishResultsShouldRejectNullValidator() {
        PublishResultsRequest request =
                new PublishResultsRequest(List.of(1L));

        assertThrows(
                IllegalArgumentException.class,
                () -> resultService.publishResults(request, null)
        );

        verify(resultRepository, never()).findAllById(any());
    }

    @Test
    void publishResultsShouldRejectAlreadyPublishedResult() {
        Result published = new Result();
        published.setId(1L);
        published.setStatus(ResultStatus.VALIDE);

        when(resultRepository.findAllById(any()))
                .thenReturn(List.of(published));

        PublishResultsRequest request =
                new PublishResultsRequest(List.of(1L));

        assertThrows(
                IllegalStateException.class,
                () -> resultService.publishResults(request, validatedBy)
        );

        verify(resultRepository, never()).saveAll(any());
    }

    @Test
    void publishResultsShouldRejectDuplicateIds() {
        PublishResultsRequest request =
                new PublishResultsRequest(List.of(1L, 1L));

        assertThrows(
                IllegalArgumentException.class,
                () -> resultService.publishResults(request, validatedBy)
        );

        verify(resultRepository, never()).findAllById(any());
    }

    @Test
    void publishResultsShouldRejectUnknownIds() {
        when(resultRepository.findAllById(any()))
                .thenReturn(List.of());

        PublishResultsRequest request =
                new PublishResultsRequest(List.of(999L));

        assertThrows(
                IllegalArgumentException.class,
                () -> resultService.publishResults(request, validatedBy)
        );

        verify(resultRepository, never()).saveAll(any());
    }

    @Test
    void publishResultsShouldPublishMultipleDraftsTogether() {
        Result first = new Result();
        first.setId(1L);
        first.setStudentUserId(studentUserId);
        first.setStatus(ResultStatus.BROUILLON);

        Result second = new Result();
        second.setId(2L);
        second.setStudentUserId(studentUserId);
        second.setStatus(ResultStatus.BROUILLON);

        Result third = new Result();
        third.setId(3L);
        third.setStudentUserId(studentUserId);
        third.setStatus(ResultStatus.BROUILLON);

        List<Result> drafts = List.of(first, second, third);

        when(resultRepository.findAllById(any()))
                .thenReturn(drafts);

        when(resultRepository.saveAll(any()))
                .thenAnswer(invocation -> invocation.getArgument(0));

        PublishResultsRequest request =
                new PublishResultsRequest(List.of(1L, 2L, 3L));

        List<ResultResponse> responses =
                resultService.publishResults(request, validatedBy);

        assertEquals(3, responses.size());

        for (ResultResponse response : responses) {
            assertEquals(ResultStatus.VALIDE, response.status());
            assertEquals(validatedBy, response.validatedBy());
            assertNotNull(response.validatedAt());

            assertEquals(
                    responses.get(0).validatedAt(),
                    response.validatedAt()
            );
        }

        verify(resultRepository).saveAll(any());
    }
}
