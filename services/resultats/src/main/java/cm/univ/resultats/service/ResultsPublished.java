package cm.univ.resultats.service;

import cm.univ.resultats.domain.Semester;

import java.util.Map;
import java.util.UUID;

/**
 * Publication validée : nombre d'UE publiées par étudiant. Publié dans la transaction, envoyé aux étudiants
 * après validation (RG7).
 */
public record ResultsPublished(String academicYear, Semester semester, Map<UUID, Integer> countByStudent,
                               String correlationId) { }
