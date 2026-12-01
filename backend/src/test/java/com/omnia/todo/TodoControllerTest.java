package com.omnia.todo;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
class TodoControllerTest {

    @Autowired
    MockMvc mvc;

    @Test
    void crudFlow() throws Exception {
        MvcResult created = mvc.perform(post("/api/todos")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"title":"장보기","dueDate":"2026-12-05","priority":"HIGH","memo":"우유, 계란"}
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.title").value("장보기"))
                .andExpect(jsonPath("$.memo").value("우유, 계란"))
                .andExpect(jsonPath("$.done").value(false))
                .andReturn();

        String id = com.jayway.jsonpath.JsonPath.read(created.getResponse().getContentAsString(), "$.id");

        mvc.perform(patch("/api/todos/{id}/toggle", id))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.done").value(true));

        mvc.perform(put("/api/todos/{id}", id)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"title":"장보기(수정)","priority":"LOW","memo":"우유만"}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.title").value("장보기(수정)"))
                .andExpect(jsonPath("$.priority").value("LOW"));

        mvc.perform(get("/api/todos"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1));

        mvc.perform(delete("/api/todos/{id}", id))
                .andExpect(status().isNoContent());

        mvc.perform(get("/api/todos/{id}", id))
                .andExpect(status().isNotFound());
        mvc.perform(get("/api/todos"))
                .andExpect(jsonPath("$.length()").value(0));
    }

    @Test
    void blankTitleIsRejected() throws Exception {
        mvc.perform(post("/api/todos")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"title\":\"\"}"))
                .andExpect(status().isBadRequest());
    }
}
