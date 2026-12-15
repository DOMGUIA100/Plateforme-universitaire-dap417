package cm.univ.resultats.repository;

import cm.univ.resultats.domain.ResultPublication;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.UUID;

public interface ResultPublicationRepository extends JpaRepository<ResultPublication, UUID> { }
