package com.omnia.common;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.CorsRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

/**
 * 다른 주소에서 뜨는 앱이 서버 API 를 호출할 수 있도록 허용.
 * <ul>
 *   <li>{@code app://omnia} — 설치형 데스크톱 앱(Electron)</li>
 *   <li>{@code https://localhost} — 안드로이드 앱(Capacitor WebView)</li>
 *   <li>{@code https://sonnyjae.github.io} — 아이폰 등 PWA(GitHub Pages)</li>
 * </ul>
 * 웹 버전은 같은 주소(nginx/Vite 프록시)로 호출하므로 CORS 와 무관하다.
 */
@Configuration
public class CorsConfig implements WebMvcConfigurer {

    static final String DEFAULT_ORIGINS = "app://omnia,https://localhost,https://sonnyjae.github.io";

    private final String[] allowedOrigins;

    public CorsConfig(@Value("${omnia.cors.allowed-origins:" + DEFAULT_ORIGINS + "}") String[] allowedOrigins) {
        this.allowedOrigins = allowedOrigins;
    }

    @Override
    public void addCorsMappings(CorsRegistry registry) {
        registry.addMapping("/api/**")
                .allowedOrigins(allowedOrigins)
                .allowedMethods("GET", "POST", "PUT", "PATCH", "DELETE")
                .allowedHeaders("Content-Type")
                .maxAge(3600);
    }
}
