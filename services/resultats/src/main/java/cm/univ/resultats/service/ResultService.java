package cm.univ.resultats.service;

import cm.univ.resultats.common.ApiException;
import cm.univ.resultats.common.AppPrincipal;
import cm.univ.resultats.domain.Result;
import cm.univ.resultats.domain.ResultPublication;
import cm.univ.resultats.domain.ResultStatus;
import cm.univ.resultats.domain.Semester;
import cm.univ.resultats.dto.ResultDtos.*;
import cm.univ.resultats.repository.ResultPublicationRepository;
import cm.univ.resultats.repository.ResultRepository;
import jakarta.validation.ConstraintViolation;
import jakarta.validation.Validator;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.slf4j.MDC;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.math.BigDecimal;
import java.nio.charset.CharacterCodingException;
import java.nio.charset.CodingErrorAction;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.util.*;

@Service
public class ResultService {
    private static final Logger log = LoggerFactory.getLogger(ResultService.class);
    static final String CSV_HEADER = "studentUserId;academicYear;semester;ueCode;ueTitle;credits;grade";
    private static final String[] COLUMNS = CSV_HEADER.split(";");

    private final ResultRepository results;
    private final ResultPublicationRepository publications;
    private final ApplicationEventPublisher events;
    private final Validator validator;
    private final Clock clock;
    private final int maxImportLines;
    private final StudentDirectory students;

    public ResultService(ResultRepository results, ResultPublicationRepository publications,
                         ApplicationEventPublisher events, Validator validator, StudentDirectory students,
                         @Value("${results.import.max-lines:5000}") int maxImportLines) {
        this.students = students;
        this.results = results;
        this.publications = publications;
        this.events = events;
        this.validator = validator;
        this.clock = Clock.systemUTC();
        this.maxImportLines = maxImportLines;
    }

    // ---------- Lecture ----------

    /** BF11 / RG4 : l'étudiant ne voit que ses notes publiées. */
    @Transactional(readOnly = true)
    public List<ResultResponse> mine(AppPrincipal principal, String year, Semester semester) {
        if (!principal.hasRole("ROLE_STUDENT")) throw ApiException.forbidden("Cette page est réservée aux étudiants.");
        return results.search(principal.userId(), ResultStatus.VALIDE, year, semester).stream()
                .map(ResultResponse::of).toList();
    }

    @Transactional(readOnly = true)
    public List<ResultResponse> ofStudent(AppPrincipal principal, UUID student, String year, Semester semester) {
        requireAcademic(principal, true);
        return results.search(student, null, year, semester).stream().map(ResultResponse::of).toList();
    }

    // ---------- Saisie (BF10) ----------

    @Transactional
    public ResultResponse draft(AppPrincipal principal, ResultDraftRequest request) {
        requireAcademic(principal, false);
        if (!students.exists(request.studentUserId())) throw unknownStudent();
        return ResultResponse.of(upsert(principal.userId(), request));
    }

    private Result upsert(UUID agent, ResultDraftRequest r) {
        String ueCode = normalizeCode(r.ueCode());
        Result result = results.findForUpdate(r.studentUserId(), r.academicYear(), r.semester(), ueCode)
                .orElseGet(() -> new Result(r.studentUserId(), r.academicYear(), r.semester(), ueCode));
        if (result.getStatus() == ResultStatus.VALIDE) {
            throw ApiException.conflict("RESULT_ALREADY_PUBLISHED",
                    "Cette note est déjà publiée : elle ne peut plus être modifiée.");
        }
        result.draft(r.ueTitle().trim(), r.credits(), r.grade(), agent);
        return results.save(result);
    }

    private static ApiException unknownStudent() {
        return ApiException.unprocessable("UNKNOWN_STUDENT", "Aucun dossier étudiant ne correspond à cet identifiant : "
                + "vérifiez-le (l'étudiant doit avoir créé son profil) avant de saisir sa note.");
    }

    private static String normalizeCode(String code) { return code.trim().toUpperCase(Locale.ROOT); }

    // ---------- Import CSV (BF10) ----------

    @Transactional
    public ResultImportReport importCsv(AppPrincipal principal, InputStream csv) {
        requireAcademic(principal, false);
        List<String> lines = readLines(csv);
        if (lines.isEmpty() || lines.get(0).isBlank()) {
            throw ApiException.unprocessable("INVALID_CSV", "Le fichier est vide. La première ligne doit être l'en-tête : "
                    + CSV_HEADER);
        }
        String header = lines.get(0).replace("﻿", "").replace(" ", "");
        if (!header.equalsIgnoreCase(CSV_HEADER)) {
            throw ApiException.unprocessable("INVALID_CSV",
                    "La première ligne doit être exactement l'en-tête : " + CSV_HEADER);
        }
        if (lines.size() - 1 > maxImportLines) {
            throw ApiException.unprocessable("INVALID_CSV",
                    "Le fichier contient trop de lignes (au plus " + maxImportLines + " notes par import).");
        }
        int imported = 0;
        List<ImportError> errors = new ArrayList<>();
        Map<String, Integer> seen = new HashMap<>();
        Map<UUID, Boolean> known = new HashMap<>();
        for (int i = 1; i < lines.size(); i++) {
            int lineNumber = i + 1;
            String line = lines.get(i);
            if (line.isBlank()) continue;
            String error;
            try {
                ResultDraftRequest request = parse(line);
                String key = request.studentUserId() + "|" + request.academicYear() + "|" + request.semester()
                        + "|" + normalizeCode(request.ueCode());
                Integer first = seen.putIfAbsent(key, lineNumber);
                if (first != null) {
                    error = "Doublon : cette note figure déjà à la ligne " + first + ".";
                } else if (!known.computeIfAbsent(request.studentUserId(), students::exists)) {
                    error = unknownStudent().getMessage();
                } else {
                    upsert(principal.userId(), request);
                    imported++;
                    continue;
                }
            } catch (LineException e) {
                error = e.getMessage();
            } catch (ApiException e) {
                // Étudiants injoignable : tout l'import est annulé, rien n'est enregistré à moitié.
                if (e.getStatus() == HttpStatus.SERVICE_UNAVAILABLE) throw e;
                error = e.getMessage();
            }
            errors.add(new ImportError(lineNumber, error));
        }
        log.info("Import CSV : {} note(s) enregistrée(s), {} ligne(s) rejetée(s)", imported, errors.size());
        return new ResultImportReport(imported, errors.size(), errors);
    }

    private static List<String> readLines(InputStream csv) {
        var decoder = StandardCharsets.UTF_8.newDecoder()
                .onMalformedInput(CodingErrorAction.REPORT).onUnmappableCharacter(CodingErrorAction.REPORT);
        try (BufferedReader reader = new BufferedReader(new InputStreamReader(csv, decoder))) {
            return reader.lines().toList();
        } catch (IOException | java.io.UncheckedIOException e) {
            if (e.getCause() instanceof CharacterCodingException || e instanceof java.io.UncheckedIOException) {
                throw ApiException.unprocessable("INVALID_CSV",
                        "Le fichier doit être encodé en UTF-8 (dans Excel : « CSV UTF-8 (délimité par des points-virgules) »).");
            }
            throw ApiException.unprocessable("INVALID_CSV", "Le fichier n'a pas pu être lu.");
        }
    }

    private ResultDraftRequest parse(String line) {
        String[] cells = line.split(";", -1);
        if (cells.length != COLUMNS.length) {
            throw new LineException("La ligne doit contenir " + COLUMNS.length + " colonnes séparées par « ; » ("
                    + cells.length + " trouvée(s)).");
        }
        for (int c = 0; c < cells.length; c++) cells[c] = cells[c].trim();
        UUID student;
        try {
            student = UUID.fromString(cells[0]);
        } catch (IllegalArgumentException e) {
            throw new LineException("L'identifiant de l'étudiant n'est pas valide.");
        }
        Semester semester;
        try {
            semester = Semester.valueOf(cells[2].toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException e) {
            throw new LineException("Le semestre doit valoir S1 ou S2.");
        }
        Integer credits;
        try {
            credits = Integer.valueOf(cells[5]);
        } catch (NumberFormatException e) {
            throw new LineException("Les crédits doivent être un nombre entier entre 1 et 30.");
        }
        BigDecimal grade;
        try {
            grade = new BigDecimal(cells[6].replace(',', '.'));
        } catch (NumberFormatException e) {
            throw new LineException("La note doit être un nombre entre 0 et 20 (par exemple 14.5).");
        }
        ResultDraftRequest request = new ResultDraftRequest(student, cells[1], semester, cells[3], cells[4], credits, grade);
        Set<ConstraintViolation<ResultDraftRequest>> violations = validator.validate(request);
        if (!violations.isEmpty()) {
            // Ordre stable : on signale la première colonne fautive, dans l'ordre de l'en-tête.
            List<String> order = Arrays.asList(COLUMNS);
            ConstraintViolation<ResultDraftRequest> first = violations.stream()
                    .min(Comparator.comparingInt((ConstraintViolation<ResultDraftRequest> v) ->
                            order.indexOf(v.getPropertyPath().toString())).thenComparing(ConstraintViolation::getMessage))
                    .orElseThrow();
            throw new LineException(first.getMessage());
        }
        return request;
    }

    private static final class LineException extends RuntimeException {
        LineException(String message) { super(message, null, false, false); }
    }

    // ---------- Publication (BF10, RG4, RG5, RG7) ----------

    @Transactional
    public ResultPublicationReport publish(AppPrincipal principal, ResultPublicationRequest request) {
        requireAcademic(principal, false);
        List<String> codes = request.ueCodes() == null ? List.of()
                : request.ueCodes().stream().map(ResultService::normalizeCode).distinct().toList();
        List<Result> drafts = codes.isEmpty()
                ? results.draftsForUpdate(request.academicYear(), request.semester())
                : results.draftsForUpdate(request.academicYear(), request.semester(), codes);
        Instant now = clock.instant();
        Map<UUID, Integer> countByStudent = new LinkedHashMap<>();
        for (Result result : drafts) {
            result.publish(principal.userId(), now);
            countByStudent.merge(result.getStudentUserId(), 1, Integer::sum);
        }
        results.saveAll(drafts);
        publications.save(new ResultPublication(request.academicYear(), request.semester(),
                codes.isEmpty() ? null : String.join(",", codes), drafts.size(), principal.userId(), now));
        if (!countByStudent.isEmpty()) {
            events.publishEvent(new ResultsPublished(request.academicYear(), request.semester(), countByStudent,
                    MDC.get("correlationId")));
        }
        log.info("Publication {} {} : {} note(s) pour {} étudiant(s)", request.academicYear(), request.semester(),
                drafts.size(), countByStudent.size());
        return new ResultPublicationReport(drafts.size(), request.academicYear(), request.semester());
    }

    // ---------- Droits ----------

    private static void requireAcademic(AppPrincipal principal, boolean adminAllowed) {
        boolean allowed = adminAllowed ? principal.hasAnyRole("ROLE_ACADEMIC_AGENT", "ROLE_ADMIN") : principal.hasRole("ROLE_ACADEMIC_AGENT");
        if (!allowed) {
            throw new ApiException(HttpStatus.FORBIDDEN, "FORBIDDEN", "Action réservée à la scolarité.");
        }
    }
}
