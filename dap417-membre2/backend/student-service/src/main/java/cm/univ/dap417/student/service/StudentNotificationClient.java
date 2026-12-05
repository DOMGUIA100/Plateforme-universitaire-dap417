package cm.univ.dap417.student.service;

import org.slf4j.Logger; import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import java.net.http.HttpClient;
import java.time.Duration;
import org.springframework.web.client.RestClientException;
import java.util.Map; import java.util.UUID;

@Component
public class StudentNotificationClient {
    private static final Logger log= LoggerFactory.getLogger(StudentNotificationClient.class);
    private final RestClient client; private final String token;
    public StudentNotificationClient(
       @Value("${partners.notifications.url:http://localhost:8086}") String url,
       @Value("${security.internal-token:dev-internal-token-change-me-32chars}") String token){HttpClient hc=HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(1)).build(); JdkClientHttpRequestFactory rf=new JdkClientHttpRequestFactory(hc); rf.setReadTimeout(Duration.ofSeconds(1)); this.client=RestClient.builder().baseUrl(url).requestFactory(rf).build();this.token=token;}
    public void notifyStudent(UUID userId,String email,String event,String title,String message,String correlationId){
        Map<String,Object> body=Map.of("recipientUserId",userId.toString(),"recipientEmail",email==null?"":email,
            "sourceService","student-service","eventType",event,"title",title,"message",message,"channel","IN_APP");
        try { client.post().uri("/api/notifications").header("X-Internal-Service-Token",token)
                .header("X-Correlation-Id",correlationId==null?"":correlationId).contentType(MediaType.APPLICATION_JSON)
                .body(body).retrieve().toBodilessEntity(); }
        catch(RestClientException ex){log.warn("Notification non envoyée (best-effort), correlationId={}",correlationId);}
    }
}
