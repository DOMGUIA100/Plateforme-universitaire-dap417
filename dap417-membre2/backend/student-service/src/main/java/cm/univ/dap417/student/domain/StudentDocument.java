package cm.univ.dap417.student.domain;

import jakarta.persistence.*;
import java.time.LocalDateTime;
import java.util.UUID;

@Entity
@Table(name="student_documents")
public class StudentDocument {
    @Id @GeneratedValue(strategy=GenerationType.UUID) private UUID id;
    @ManyToOne(fetch=FetchType.LAZY, optional=false) @JoinColumn(name="student_id", nullable=false) private Student student;
    @Enumerated(EnumType.STRING) @Column(name="doc_type", nullable=false, length=30) private DocumentType docType;
    @Column(name="original_filename", nullable=false, length=255) private String originalFilename;
    @Column(name="mime_type", nullable=false, length=100) private String mimeType;
    @Column(name="size_bytes", nullable=false) private long sizeBytes;
    @Column(name="storage_path", nullable=false, length=1000) private String storagePath;
    @Enumerated(EnumType.STRING) @Column(name="compliance_status", nullable=false, length=30) private ComplianceStatus complianceStatus;
    @Column(name="rejection_reason", length=1000) private String rejectionReason;
    @Column(name="verified_by") private UUID verifiedBy;
    @Column(name="verified_at") private LocalDateTime verifiedAt;
    @Column(name="uploaded_at", nullable=false) private LocalDateTime uploadedAt;
    @PrePersist void onCreate(){if(uploadedAt==null) uploadedAt=LocalDateTime.now(); if(complianceStatus==null) complianceStatus=ComplianceStatus.EN_ATTENTE;}
    public UUID getId(){return id;} public Student getStudent(){return student;} public void setStudent(Student v){student=v;}
    public DocumentType getDocType(){return docType;} public void setDocType(DocumentType v){docType=v;}
    public String getOriginalFilename(){return originalFilename;} public void setOriginalFilename(String v){originalFilename=v;}
    public String getMimeType(){return mimeType;} public void setMimeType(String v){mimeType=v;}
    public long getSizeBytes(){return sizeBytes;} public void setSizeBytes(long v){sizeBytes=v;}
    public String getStoragePath(){return storagePath;} public void setStoragePath(String v){storagePath=v;}
    public ComplianceStatus getComplianceStatus(){return complianceStatus;} public void setComplianceStatus(ComplianceStatus v){complianceStatus=v;}
    public String getRejectionReason(){return rejectionReason;} public void setRejectionReason(String v){rejectionReason=v;}
    public UUID getVerifiedBy(){return verifiedBy;} public void setVerifiedBy(UUID v){verifiedBy=v;}
    public LocalDateTime getVerifiedAt(){return verifiedAt;} public void setVerifiedAt(LocalDateTime v){verifiedAt=v;}
    public LocalDateTime getUploadedAt(){return uploadedAt;}
}
