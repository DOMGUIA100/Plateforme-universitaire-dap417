package cm.univ.dap417.student.service;

import cm.univ.dap417.student.common.ApiException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.nio.file.*;
import java.util.Locale;
import java.util.UUID;

@Service
public class DocumentStorageService {
    public static final long MAX_BYTES = 5L * 1024 * 1024;
    private static final String PDF="application/pdf", JPG="image/jpeg", PNG="image/png";
    private final Path root;
    @org.springframework.beans.factory.annotation.Autowired
    public DocumentStorageService(@org.springframework.beans.factory.annotation.Value("${app.storage.root:./var/uploads/students}") String root) {
        this(Path.of(root));
    }
    DocumentStorageService(Path root) { this.root=root.toAbsolutePath().normalize(); }

    public StoredFile store(UUID studentId, MultipartFile file) throws IOException {
        if (file == null || file.isEmpty()) throw ApiException.unprocessable("EMPTY_FILE", "Sélectionnez un fichier non vide.");
        if (file.getSize() > MAX_BYTES) throw new ApiException(HttpStatus.PAYLOAD_TOO_LARGE,"FILE_TOO_LARGE","Le fichier doit faire 5 Mo maximum.");
        String mime = file.getContentType()==null ? "" : file.getContentType().toLowerCase(Locale.ROOT);
        if (!SetOfMime.ALLOWED.contains(mime)) throw new ApiException(HttpStatus.UNSUPPORTED_MEDIA_TYPE, "UNSUPPORTED_FILE_TYPE", "Formats autorisés : PDF, JPEG et PNG.");
        byte[] bytes=file.getBytes();
        if (!matchesSignature(mime,bytes)) throw ApiException.unprocessable("INVALID_FILE_CONTENT", "Le contenu du fichier ne correspond pas à son type MIME.");
        String extension=switch(mime){case PDF->".pdf";case JPG->".jpg";case PNG->".png";default->throw new IllegalStateException();};
        Path directory=root.resolve(studentId.toString()).normalize();
        if (!directory.startsWith(root)) throw ApiException.badRequest("INVALID_PATH", "Chemin de stockage invalide.");
        Files.createDirectories(directory);
        String storedName=UUID.randomUUID()+extension;
        Path target=directory.resolve(storedName).normalize();
        if (!target.startsWith(directory)) throw ApiException.badRequest("INVALID_PATH", "Chemin de stockage invalide.");
        Files.write(target,bytes,StandardOpenOption.CREATE_NEW,StandardOpenOption.WRITE);
        String original=StringUtils.cleanPath(file.getOriginalFilename()==null?"document":file.getOriginalFilename().replace('\\','/'));
        if (original.contains("..") || original.contains("/") || original.contains("\\")) original="document"+extension;
        return new StoredFile(original,mime,file.getSize(),target.toString());
    }

    public Path resolveForDownload(UUID studentId,String storedPath) throws IOException {
        Path studentDirectory=root.resolve(studentId.toString()).normalize();
        Path file=Path.of(storedPath).toAbsolutePath().normalize();
        if (!studentDirectory.startsWith(root) || !file.startsWith(studentDirectory) || !Files.isRegularFile(file))
            throw ApiException.notFound("Fichier introuvable.");
        return file;
    }
    public void deleteQuietly(String path){try{Files.deleteIfExists(Path.of(path));}catch(Exception ignored){}}
    private boolean matchesSignature(String mime,byte[] b){
        if (PDF.equals(mime)) return b.length>=5 && b[0]=='%' && b[1]=='P' && b[2]=='D' && b[3]=='F' && b[4]=='-';
        if (JPG.equals(mime)) return b.length>=3 && (b[0]&255)==0xFF && (b[1]&255)==0xD8 && (b[2]&255)==0xFF;
        return PNG.equals(mime) && b.length>=8 && (b[0]&255)==0x89 && b[1]=='P' && b[2]=='N' && b[3]=='G' && (b[4]&255)==0x0D && (b[5]&255)==0x0A && (b[6]&255)==0x1A && (b[7]&255)==0x0A;
    }
    private static class SetOfMime { static final java.util.Set<String> ALLOWED=java.util.Set.of(PDF,JPG,PNG); }
    public record StoredFile(String originalFilename,String mimeType,long sizeBytes,String storagePath){}
}
