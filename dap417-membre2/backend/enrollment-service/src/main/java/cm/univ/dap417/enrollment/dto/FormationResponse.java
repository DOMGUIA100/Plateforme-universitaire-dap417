package cm.univ.dap417.enrollment.dto;
import cm.univ.dap417.enrollment.domain.Formation; import java.math.BigDecimal; import java.util.UUID;
public record FormationResponse(UUID id,String code,String title,String academicYear,BigDecimal tuitionFee){public static FormationResponse from(Formation f){return new FormationResponse(f.getId(),f.getCode(),f.getTitle(),f.getAcademicYear(),f.getTuitionFee());}}
