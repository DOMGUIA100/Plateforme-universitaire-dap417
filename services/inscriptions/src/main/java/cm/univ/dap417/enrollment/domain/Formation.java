package cm.univ.dap417.enrollment.domain;

import jakarta.persistence.*; import java.math.BigDecimal; import java.util.UUID;
@Entity @Table(name="formations")
public class Formation {
    @Id private UUID id;
    @Column(nullable=false,unique=true,length=30) private String code;
    @Column(nullable=false,length=160) private String title;
    @Column(name="academic_year",nullable=false,length=20) private String academicYear;
    @Column(name="tuition_fee",nullable=false,precision=10,scale=2) private BigDecimal tuitionFee;
    @Column(nullable=false) private boolean active;
    /** Amélioration 22 : dernier jour pour s'inscrire (inclus) ; null : pas de date limite. */
    @Column(name="closes_on") private java.time.LocalDate closesOn;
    public UUID getId(){return id;} public void setId(UUID v){id=v;}
    public String getCode(){return code;} public void setCode(String v){code=v;}
    public String getTitle(){return title;} public void setTitle(String v){title=v;}
    public String getAcademicYear(){return academicYear;} public void setAcademicYear(String v){academicYear=v;}
    public BigDecimal getTuitionFee(){return tuitionFee;} public void setTuitionFee(BigDecimal v){tuitionFee=v;}
    public boolean isActive(){return active;} public void setActive(boolean v){active=v;}
    public java.time.LocalDate getClosesOn(){return closesOn;} public void setClosesOn(java.time.LocalDate v){closesOn=v;}
    /** Ouverte ce jour-là : active et date limite non dépassée. */
    public boolean isOpenOn(java.time.LocalDate day){return active && (closesOn==null || !day.isAfter(closesOn));}
}
