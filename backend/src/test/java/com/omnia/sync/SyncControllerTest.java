package com.omnia.sync;

import com.jayway.jsonpath.JsonPath;
import com.omnia.assignment.AssignmentRepository;
import com.omnia.note.NoteRepository;
import com.omnia.schedule.ScheduleRepository;
import com.omnia.todo.TodoRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import java.util.UUID;

import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
class SyncControllerTest {

    @Autowired
    MockMvc mvc;
    @Autowired
    TodoRepository todoRepository;
    @Autowired
    ScheduleRepository scheduleRepository;
    @Autowired
    AssignmentRepository assignmentRepository;
    @Autowired
    NoteRepository noteRepository;

    @BeforeEach
    @AfterEach
    void clean() {
        todoRepository.deleteAll();
        scheduleRepository.deleteAll();
        assignmentRepository.deleteAll();
        noteRepository.deleteAll();
    }

    @Test
    void assignmentRoundTripAndLastEditWins() throws Exception {
        String id = UUID.randomUUID().toString();
        String base = """
                {"id":"%s","title":"매출 보고서","requester":" 김팀장 ","assignedDate":"2026-12-01",
                 "dueDate":"2026-12-05","dueTime":"18:00:00","status":"%s","priority":"HIGH",
                 "instructions":"- 엑셀 첨부","result":%s,"deleted":false,"editedAt":"%s"}
                """;
        sync("{\"assignments\":[" + base.formatted(id, "IN_PROGRESS", "null", "2026-12-01T01:00:00Z") + "]}")
                .andExpect(jsonPath("$.assignments[0].requester").value("김팀장"))
                .andExpect(jsonPath("$.assignments[0].dueTime").value("18:00:00"))
                .andExpect(jsonPath("$.assignments[0].status").value("IN_PROGRESS"));

        sync("{\"assignments\":[" + base.formatted(id, "DONE", "\"메일로 보고\"", "2026-12-01T02:00:00Z") + "]}")
                .andExpect(jsonPath("$.assignments[0].status").value("DONE"))
                .andExpect(jsonPath("$.assignments[0].result").value("메일로 보고"))
                .andExpect(jsonPath("$.assignments[0].checklist.length()").value(0));

        // 하위 체크리스트: 줄바꿈·빈 항목 정규화, 저장 후 그대로 복원
        String withChecklist = base.formatted(id, "IN_PROGRESS", "null", "2026-12-01T03:00:00Z")
                .replace("\"deleted\":false", """
                        "checklist":[{"text":"자료 수집","done":true},{"text":" 초안\\n작성 ","done":false},{"text":"  ","done":false}],
                        "deleted":false""");
        sync("{\"assignments\":[" + withChecklist + "]}")
                .andExpect(jsonPath("$.assignments[0].checklist.length()").value(2))
                .andExpect(jsonPath("$.assignments[0].checklist[0].text").value("자료 수집"))
                .andExpect(jsonPath("$.assignments[0].checklist[0].done").value(true))
                .andExpect(jsonPath("$.assignments[0].checklist[1].text").value("초안 작성"))
                .andExpect(jsonPath("$.assignments[0].checklist[1].done").value(false));
        sync("{\"since\":null}")
                .andExpect(jsonPath("$.assignments[0].checklist[1].text").value("초안 작성"));

        // 지시자 없음 → 거부
        String bad = UUID.randomUUID().toString();
        sync("""
                {"assignments":[{"id":"%s","title":"x","requester":"","assignedDate":"2026-12-01","editedAt":"2026-12-01T01:00:00Z"}]}
                """.formatted(bad))
                .andExpect(jsonPath("$.rejected[0]").value(bad));
    }

    @Test
    void noteTagsAreNormalized() throws Exception {
        String id = UUID.randomUUID().toString();
        sync("""
                {"notes":[{"id":"%s","title":"","content":"# 회의록\\n- [ ] 할 것","pinned":true,
                           "tags":[" 업무 ","#회의","업무",""],"deleted":false,"editedAt":"2026-12-01T01:00:00Z"}]}
                """.formatted(id))
                .andExpect(jsonPath("$.notes[0].title").doesNotExist())
                .andExpect(jsonPath("$.notes[0].pinned").value(true))
                .andExpect(jsonPath("$.notes[0].tags.length()").value(2))
                .andExpect(jsonPath("$.notes[0].tags[0]").value("업무"))
                .andExpect(jsonPath("$.notes[0].tags[1]").value("회의"));

        // 제목·내용 모두 비면 거부
        String empty = UUID.randomUUID().toString();
        sync("""
                {"notes":[{"id":"%s","title":" ","content":"","editedAt":"2026-12-01T01:00:00Z"}]}
                """.formatted(empty))
                .andExpect(jsonPath("$.rejected[0]").value(empty));
    }

    @Test
    void todoDetailsRoundTripAndKeptForOldClients() throws Exception {
        String id = UUID.randomUUID().toString();
        sync("""
                {"todos":[{"id":"%s","title":"보고서","done":false,"dueDate":"2026-12-15","dueTime":"14:30",
                           "status":"IN_PROGRESS","result":"초안 완료","checklist":[{"text":" 자료 수집 ","done":true},{"text":"","done":false}],
                           "editedAt":"2026-12-01T01:00:00Z"}]}
                """.formatted(id))
                .andExpect(jsonPath("$.todos[0].dueTime").value("14:30:00"))
                .andExpect(jsonPath("$.todos[0].status").value("IN_PROGRESS"))
                .andExpect(jsonPath("$.todos[0].result").value("초안 완료"))
                .andExpect(jsonPath("$.todos[0].checklist.length()").value(1))
                .andExpect(jsonPath("$.todos[0].checklist[0].text").value("자료 수집"));

        // 이 기능 이전 앱이 보낸 수정(자세히 항목 없음)은 자세히 값을 지우지 않는다
        sync("""
                {"todos":[{"id":"%s","title":"보고서 v2","done":false,"dueDate":"2026-12-15","editedAt":"2026-12-01T02:00:00Z"}]}
                """.formatted(id))
                .andExpect(jsonPath("$.todos[0].title").value("보고서 v2"))
                .andExpect(jsonPath("$.todos[0].status").value("IN_PROGRESS"))
                .andExpect(jsonPath("$.todos[0].checklist.length()").value(1));

        // 마감일이 없으면 마감 시각도 없다, '대기'는 null
        sync("""
                {"todos":[{"id":"%s","title":"보고서 v3","done":false,"dueTime":"09:00","status":"TODO","checklist":[],
                           "editedAt":"2026-12-01T03:00:00Z"}]}
                """.formatted(id))
                .andExpect(jsonPath("$.todos[0].dueTime").doesNotExist())
                .andExpect(jsonPath("$.todos[0].status").doesNotExist())
                .andExpect(jsonPath("$.todos[0].checklist.length()").value(0));
    }

    private ResultActions sync(String json) throws Exception {
        return mvc.perform(post("/api/sync").contentType(MediaType.APPLICATION_JSON).content(json))
                .andExpect(status().isOk());
    }

    private static String todo(String id, String title, String editedAt, boolean deleted) {
        return """
                {"id":"%s","title":"%s","done":false,"priority":"HIGH","deleted":%s,
                 "createdAt":"2026-12-01T00:00:00Z","editedAt":"%s"}
                """.formatted(id, title, deleted, editedAt);
    }

    @Test
    void pushesNewItemsFromDeviceAndPullsEverythingOnFirstSync() throws Exception {
        String todoId = UUID.randomUUID().toString();
        String scheduleId = UUID.randomUUID().toString();

        // REST 로 만든 항목도 첫 동기화에서 내려와야 한다
        mvc.perform(post("/api/todos").contentType(MediaType.APPLICATION_JSON).content("{\"title\":\"서버에서 만든 할 일\"}"))
                .andExpect(status().isCreated());

        sync("""
                {"since":null,
                 "todos":[%s],
                 "schedules":[{"id":"%s","title":"오프라인 일정","allDay":true,"startAt":"2026-12-10T00:00:00",
                               "deleted":false,"editedAt":"2026-12-01T01:00:00Z"}]}
                """.formatted(todo(todoId, "오프라인 할 일", "2026-12-01T01:00:00Z", false), scheduleId))
                .andExpect(jsonPath("$.serverTime").exists())
                .andExpect(jsonPath("$.todos.length()").value(2))
                .andExpect(jsonPath("$.todos[*].title").value(hasItem("오프라인 할 일")))
                .andExpect(jsonPath("$.todos[*].title").value(hasItem("서버에서 만든 할 일")))
                .andExpect(jsonPath("$.schedules[0].id").value(scheduleId))
                .andExpect(jsonPath("$.schedules[0].endAt").value("2026-12-10T00:00:00"))
                .andExpect(jsonPath("$.rejected.length()").value(0));

        // 기기에서 만든 id 그대로 REST 로도 조회된다
        mvc.perform(get("/api/todos/{id}", todoId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.title").value("오프라인 할 일"))
                .andExpect(jsonPath("$.priority").value("HIGH"));
    }

    @Test
    void lastEditWins() throws Exception {
        String id = UUID.randomUUID().toString();
        sync("{\"todos\":[" + todo(id, "원본", "2026-12-01T01:00:00Z", false) + "]}");

        // 더 늦게 수정한 기기 → 반영
        sync("{\"todos\":[" + todo(id, "나중 수정", "2026-12-01T03:00:00Z", false) + "]}")
                .andExpect(jsonPath("$.todos[0].title").value("나중 수정"));

        // 그보다 먼저 수정한(오프라인이던) 기기 → 무시되고 서버 최신본을 돌려받는다
        sync("{\"since\":\"2100-01-01T00:00:00Z\",\"todos\":[" + todo(id, "옛날 수정", "2026-12-01T02:00:00Z", false) + "]}")
                .andExpect(jsonPath("$.todos.length()").value(1))
                .andExpect(jsonPath("$.todos[0].title").value("나중 수정"))
                .andExpect(jsonPath("$.todos[0].editedAt").value("2026-12-01T03:00:00Z"));

        mvc.perform(get("/api/todos/{id}", id)).andExpect(jsonPath("$.title").value("나중 수정"));
    }

    @Test
    void deletionPropagates() throws Exception {
        String id = UUID.randomUUID().toString();
        sync("{\"todos\":[" + todo(id, "지울 것", "2026-12-01T01:00:00Z", false) + "]}");
        sync("{\"todos\":[" + todo(id, "지울 것", "2026-12-01T02:00:00Z", true) + "]}")
                .andExpect(jsonPath("$.todos[0].deleted").value(true));

        mvc.perform(get("/api/todos/{id}", id)).andExpect(status().isNotFound());
        mvc.perform(get("/api/todos")).andExpect(jsonPath("$[*].id").value(not(hasItem(id))));
    }

    @Test
    void sinceReturnsOnlyLaterChanges() throws Exception {
        String body = sync("{\"since\":null}").andReturn().getResponse().getContentAsString();
        String serverTime = JsonPath.read(body, "$.serverTime");

        // since 이후 변경이 없으면 빈 목록 (먼 미래 since 로 확인)
        sync("{\"since\":\"2100-01-01T00:00:00Z\"}")
                .andExpect(jsonPath("$.todos.length()").value(0))
                .andExpect(jsonPath("$.schedules.length()").value(0));

        // 다른 기기(REST)에서 변경 → 다음 동기화에 내려온다
        mvc.perform(post("/api/todos").contentType(MediaType.APPLICATION_JSON).content("{\"title\":\"다른 기기\"}"));
        sync("{\"since\":\"" + serverTime + "\"}")
                .andExpect(jsonPath("$.todos[*].title").value(hasItem("다른 기기")));
    }

    @Test
    void invalidItemsAreRejected() throws Exception {
        String badTodo = UUID.randomUUID().toString();
        String badSchedule = UUID.randomUUID().toString();
        sync("""
                {"todos":[%s],
                 "schedules":[{"id":"%s","title":"거꾸로","startAt":"2026-12-10T15:00:00","endAt":"2026-12-10T14:00:00",
                               "editedAt":"2026-12-01T01:00:00Z"}]}
                """.formatted(todo(badTodo, " ", "2026-12-01T01:00:00Z", false), badSchedule))
                .andExpect(jsonPath("$.rejected.length()").value(2))
                .andExpect(jsonPath("$.todos.length()").value(0));
    }

    @Test
    void recurrenceRoundTripAndNormalized() throws Exception {
        String scheduleId = UUID.randomUUID().toString();
        String todoId = UUID.randomUUID().toString();
        String noDueTodo = UUID.randomUUID().toString();
        sync("""
                {"schedules":[{"id":"%s","title":"주간 회의","startAt":"2026-12-07T10:00:00","endAt":"2026-12-07T11:00:00",
                   "recurrence":{"freq":"WEEKLY","weekdays":[3,1,1],"except":["2026-12-21","2026-12-14","2026-12-21"]},
                   "editedAt":"2026-12-01T01:00:00Z"}],
                 "todos":[{"id":"%s","title":"월간 보고","dueDate":"2026-12-31",
                   "recurrence":{"freq":"MONTHLY","interval":1,"until":"2027-06-30","anchor":"2026-10-31"},"editedAt":"2026-12-01T01:00:00Z"},
                  {"id":"%s","title":"마감 없음","recurrence":{"freq":"DAILY"},"editedAt":"2026-12-01T01:00:00Z"}]}
                """.formatted(scheduleId, todoId, noDueTodo))
                .andExpect(jsonPath("$.rejected.length()").value(0))
                .andExpect(jsonPath("$.schedules[0].recurrence.freq").value("WEEKLY"))
                .andExpect(jsonPath("$.schedules[0].recurrence.interval").value(1))
                .andExpect(jsonPath("$.schedules[0].recurrence.weekdays.length()").value(2))
                .andExpect(jsonPath("$.schedules[0].recurrence.weekdays[0]").value(1))
                .andExpect(jsonPath("$.schedules[0].recurrence.except[0]").value("2026-12-14"))
                .andExpect(jsonPath("$.schedules[0].recurrence.except.length()").value(2))
                .andExpect(jsonPath("$.todos[?(@.title=='월간 보고')].recurrence.until").value(hasItem("2027-06-30")))
                // 마감일 없는 할 일은 반복 규칙을 버린다
                .andExpect(jsonPath("$.todos[?(@.title=='마감 없음')].recurrence").value(hasItem((Object) null)));

        // DB 왕복 후(다음 동기화)에도 그대로
        sync("{\"since\":null}")
                .andExpect(jsonPath("$.schedules[0].recurrence.weekdays[1]").value(3))
                .andExpect(jsonPath("$.todos[?(@.title=='월간 보고')].recurrence.freq").value(hasItem("MONTHLY")))
                .andExpect(jsonPath("$.todos[?(@.title=='월간 보고')].recurrence.anchor").value(hasItem("2026-10-31")));

        // 반복 규칙 해제
        sync("""
                {"schedules":[{"id":"%s","title":"주간 회의","startAt":"2026-12-07T10:00:00","endAt":"2026-12-07T11:00:00",
                   "recurrence":null,"editedAt":"2026-12-02T01:00:00Z"}]}
                """.formatted(scheduleId))
                .andExpect(jsonPath("$.schedules[0].recurrence").doesNotExist());
    }

    @Test
    void completedAtKeptOnlyWhenDone() throws Exception {
        String done = UUID.randomUUID().toString();
        String open = UUID.randomUUID().toString();
        String task = UUID.randomUUID().toString();
        sync("""
                {"todos":[{"id":"%s","title":"done","done":true,"completedAt":"2026-12-02T03:00:00Z","sortOrder":1.5,"tags":[" #ProjA ","ProjA","b"],"editedAt":"2026-12-02T03:00:00Z"},
                          {"id":"%s","title":"open","done":false,"completedAt":"2026-12-02T03:00:00Z","editedAt":"2026-12-02T03:00:00Z"}],
                 "assignments":[{"id":"%s","title":"t","requester":"r","assignedDate":"2026-12-01","status":"DONE","priority":"LOW",
                                 "completedAt":"2026-12-02T04:00:00Z","tags":["ProjA"],"editedAt":"2026-12-02T04:00:00Z"}]}
                """.formatted(done, open, task))
                .andExpect(jsonPath("$.todos[?(@.title=='done')].completedAt").value(hasItem("2026-12-02T03:00:00Z")))
                .andExpect(jsonPath("$.todos[?(@.title=='open')].completedAt").value(hasItem((Object) null)))
                .andExpect(jsonPath("$.todos[?(@.title=='done')].sortOrder").value(hasItem(1.5)))
                .andExpect(jsonPath("$.todos[?(@.title=='open')].sortOrder").value(hasItem((Object) null)))
                .andExpect(jsonPath("$.assignments[0].completedAt").value("2026-12-02T04:00:00Z"))
                .andExpect(jsonPath("$.assignments[0].tags[0]").value("ProjA"))
                .andExpect(jsonPath("$.todos[?(@.title=='done')].tags[0]").value(hasItem("ProjA")))
                .andExpect(jsonPath("$.todos[?(@.title=='done')].tags[1]").value(hasItem("b")))
                .andExpect(jsonPath("$.todos[?(@.title=='open')].tags.length()").value(hasItem(0)));
    }

    @Test
    void noteLinksAreValidated() throws Exception {
        String note = UUID.randomUUID().toString();
        String target = UUID.randomUUID().toString();
        sync("""
                {"notes":[{"id":"%s","title":"회의록","links":["assignments:%s","assignments:%s","todos:%s","bad"],
                           "editedAt":"2026-12-02T03:00:00Z"}]}
                """.formatted(note, target, target, target))
                .andExpect(jsonPath("$.notes[0].links.length()").value(1))
                .andExpect(jsonPath("$.notes[0].links[0]").value("assignments:" + target));
        sync("{\"since\":null}")
                .andExpect(jsonPath("$.notes[0].links[0]").value("assignments:" + target));
    }

    @Test
    void invalidRecurrenceIsRejected() throws Exception {
        String a = UUID.randomUUID().toString();
        String b = UUID.randomUUID().toString();
        sync("""
                {"schedules":[{"id":"%s","title":"잘못된 간격","startAt":"2026-12-07T10:00:00","endAt":"2026-12-07T11:00:00",
                   "recurrence":{"freq":"DAILY","interval":0},"editedAt":"2026-12-01T01:00:00Z"}],
                 "todos":[{"id":"%s","title":"잘못된 요일","dueDate":"2026-12-07",
                   "recurrence":{"freq":"WEEKLY","weekdays":[7]},"editedAt":"2026-12-01T01:00:00Z"}]}
                """.formatted(a, b))
                .andExpect(jsonPath("$.rejected.length()").value(2));
    }
}
