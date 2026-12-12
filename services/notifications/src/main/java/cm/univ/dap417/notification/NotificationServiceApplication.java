package cm.univ.dap417.notification;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableAsync;
import org.springframework.scheduling.annotation.EnableScheduling;

/** Service Notifications (M1, port 8086) : notifications dans l'application et par e-mail, file de reprise. */
@SpringBootApplication
@EnableScheduling
@EnableAsync
public class NotificationServiceApplication {
    public static void main(String[] args) { SpringApplication.run(NotificationServiceApplication.class, args); }
}
