package cm.univ.dap417.enrollment;
import org.springframework.boot.SpringApplication; import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;
@SpringBootApplication
@EnableScheduling
public class EnrollmentServiceApplication { public static void main(String[] args){SpringApplication.run(EnrollmentServiceApplication.class,args);} }
