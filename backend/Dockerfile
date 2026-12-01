# ── 빌드 ──────────────────────────────────────────────
FROM eclipse-temurin:21-jdk AS build
WORKDIR /app

# 의존성 먼저 받아 두기 (소스만 바뀌면 이 층은 캐시 재사용)
COPY gradlew settings.gradle build.gradle ./
COPY gradle gradle
# Windows 에서 체크아웃하면 CRLF 일 수 있어 LF 로 변환
RUN sed -i 's/\r$//' gradlew && chmod +x gradlew && ./gradlew --no-daemon dependencies > /dev/null

COPY src src
RUN ./gradlew --no-daemon bootJar -x test

# ── 실행 ──────────────────────────────────────────────
FROM eclipse-temurin:21-jre
RUN useradd --system --uid 1001 omnia
WORKDIR /app
COPY --from=build /app/build/libs/omnia.jar app.jar
USER omnia

# 컨테이너 메모리 한도의 75% 까지 힙 사용, 메모리 부족 시 즉시 종료(→ 자동 재시작)
ENV JAVA_TOOL_OPTIONS="-XX:MaxRAMPercentage=75 -XX:+ExitOnOutOfMemoryError" \
    TZ=Asia/Seoul
EXPOSE 8080
ENTRYPOINT ["java", "-jar", "app.jar"]
