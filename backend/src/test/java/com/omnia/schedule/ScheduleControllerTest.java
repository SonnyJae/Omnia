package com.omnia.schedule;

import com.jayway.jsonpath.JsonPath;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
class ScheduleControllerTest {

    @Autowired
    MockMvc mvc;

    @Autowired
    ScheduleRepository repository;

    @BeforeEach
    void clean() {
        repository.deleteAll();
    }

    private String create(String json) throws Exception {
        String body = mvc.perform(post("/api/schedules")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        return JsonPath.read(body, "$.id");
    }

    @Test
    void crudFlow() throws Exception {
        String id = create("""
                {"title":"치과","startAt":"2026-12-05T14:00:00","endAt":"2026-12-05T15:00:00",
                 "location":"강남","memo":"스케일링"}
                """);

        mvc.perform(get("/api/schedules/{id}", id))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.title").value("치과"))
                .andExpect(jsonPath("$.allDay").value(false))
                .andExpect(jsonPath("$.startAt").value("2026-12-05T14:00:00"))
                .andExpect(jsonPath("$.location").value("강남"));

        // 하루 종일로 변경하면 시각은 00:00 으로 정규화된다
        mvc.perform(put("/api/schedules/{id}", id)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"title":"치과(변경)","allDay":true,"startAt":"2026-12-06T09:30:00"}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.title").value("치과(변경)"))
                .andExpect(jsonPath("$.allDay").value(true))
                .andExpect(jsonPath("$.startAt").value("2026-12-06T00:00:00"))
                .andExpect(jsonPath("$.endAt").value("2026-12-06T00:00:00"));

        mvc.perform(delete("/api/schedules/{id}", id))
                .andExpect(status().isNoContent());
        mvc.perform(get("/api/schedules/{id}", id))
                .andExpect(status().isNotFound());
    }

    @Test
    void listReturnsOverlappingSchedulesInRange() throws Exception {
        create("""
                {"title":"11월 일정","startAt":"2026-11-20T10:00:00","endAt":"2026-11-20T11:00:00"}
                """);
        create("""
                {"title":"월말~월초 여행","allDay":true,"startAt":"2026-11-29T00:00:00","endAt":"2026-12-02T00:00:00"}
                """);
        create("""
                {"title":"12월 말일","startAt":"2026-12-31T23:00:00","endAt":"2026-12-31T23:30:00"}
                """);
        create("""
                {"title":"1월 일정","allDay":true,"startAt":"2027-01-01T00:00:00"}
                """);

        mvc.perform(get("/api/schedules").param("from", "2026-12-01").param("to", "2026-12-31"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].title").value("월말~월초 여행"))
                .andExpect(jsonPath("$[1].title").value("12월 말일"));
    }

    @Test
    void endBeforeStartIsRejected() throws Exception {
        mvc.perform(post("/api/schedules")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"title":"이상한 일정","startAt":"2026-12-05T15:00:00","endAt":"2026-12-05T14:00:00"}
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value("종료 일시가 시작 일시보다 빠릅니다."));
    }

    @Test
    void missingTitleOrStartIsRejected() throws Exception {
        mvc.perform(post("/api/schedules")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"title\":\"\"}"))
                .andExpect(status().isBadRequest());
    }
}
