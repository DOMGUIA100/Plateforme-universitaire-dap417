package cm.univ.dap417.student.service;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.mock.web.MockMultipartFile;
import java.nio.file.Path;
import java.util.UUID;
import static org.assertj.core.api.Assertions.*;

class DocumentStorageServiceTest {
    @TempDir Path temp;

    @Test void storesPdfWithGeneratedNameInsideStudentDirectory() throws Exception {
        DocumentStorageService storage = new DocumentStorageService(temp);
        byte[] pdf = "%PDF-1.7\ncontent".getBytes(java.nio.charset.StandardCharsets.US_ASCII);
        var file = new MockMultipartFile("file", "../../notes.pdf", "application/pdf", pdf);
        UUID studentId = UUID.randomUUID();
        var saved = storage.store(studentId, file);
        assertThat(Path.of(saved.storagePath())).exists();
        assertThat(Path.of(saved.storagePath()).getParent()).isEqualTo(temp.resolve(studentId.toString()));
        assertThat(saved.originalFilename()).doesNotContain("..").doesNotContain("/");
    }

    @Test void rejectsFileLargerThanFiveMegabytesWith413() {
        DocumentStorageService storage = new DocumentStorageService(temp);
        byte[] bytes = new byte[(int) DocumentStorageService.MAX_BYTES + 1];
        bytes[0] = '%'; bytes[1] = 'P'; bytes[2] = 'D'; bytes[3] = 'F'; bytes[4] = '-';
        var file = new MockMultipartFile("file", "too-large.pdf", "application/pdf", bytes);
        assertThatThrownBy(() -> storage.store(UUID.randomUUID(), file))
                .isInstanceOf(cm.univ.dap417.student.common.ApiException.class)
                .satisfies(ex -> assertThat(((cm.univ.dap417.student.common.ApiException) ex).getStatus())
                        .isEqualTo(org.springframework.http.HttpStatus.PAYLOAD_TOO_LARGE));
    }

    @Test void rejectsContentWithFalseMimeSignature() {
        DocumentStorageService storage = new DocumentStorageService(temp);
        var file = new MockMultipartFile("file", "not-a-pdf.pdf", "application/pdf", "not a pdf".getBytes());
        assertThatThrownBy(() -> storage.store(UUID.randomUUID(), file))
                .isInstanceOf(cm.univ.dap417.student.common.ApiException.class)
                .hasMessageContaining("ne correspond pas");
    }

    @Test void refusesUnknownMimeType() {
        DocumentStorageService storage = new DocumentStorageService(temp);
        var file = new MockMultipartFile("file", "script.exe", "application/octet-stream", new byte[]{1,2,3});
        assertThatThrownBy(() -> storage.store(UUID.randomUUID(), file))
                .isInstanceOf(cm.univ.dap417.student.common.ApiException.class);
    }
}
