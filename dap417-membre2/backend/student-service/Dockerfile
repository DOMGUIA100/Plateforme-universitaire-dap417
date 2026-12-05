FROM maven:3.9.11-eclipse-temurin-21 AS build
WORKDIR /workspace
COPY pom.xml ./pom.xml
COPY backend ./backend
RUN mvn -B -pl backend/student-service -am -DskipTests package

FROM eclipse-temurin:21-jre
WORKDIR /app
RUN mkdir -p /app/uploads/students && chown -R 10001:0 /app
COPY --from=build /workspace/backend/student-service/target/student-service-1.0.0-SNAPSHOT.jar /app/app.jar
USER 10001
EXPOSE 8082
ENTRYPOINT ["java","-jar","/app/app.jar"]
