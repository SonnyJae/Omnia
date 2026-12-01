package com.omnia.sync;

import com.omnia.common.BaseEntity;
import com.omnia.schedule.Schedule;
import com.omnia.schedule.ScheduleRepository;
import com.omnia.todo.Todo;
import com.omnia.todo.TodoRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

/**
 * 기기 ↔ 서버 동기화.
 * <ol>
 *   <li>기기 변경분 반영: 같은 항목이면 editedAt(실제 수정 시각)이 더 늦은 쪽이 이긴다</li>
 *   <li>since 이후 서버에서 바뀐 항목(삭제 포함) + 충돌에서 서버가 이긴 항목을 돌려준다</li>
 * </ol>
 */
@Service
public class SyncService {

    /** DB 시각 정밀도(마이크로초) 반올림 등으로 경계 항목을 놓치지 않도록 약간 겹쳐서 조회 (중복은 기기에서 무해) */
    private static final long SINCE_OVERLAP_SECONDS = 1;
    private static final int TITLE_MAX = 200;

    private final TodoRepository todoRepository;
    private final ScheduleRepository scheduleRepository;

    public SyncService(TodoRepository todoRepository, ScheduleRepository scheduleRepository) {
        this.todoRepository = todoRepository;
        this.scheduleRepository = scheduleRepository;
    }

    @Transactional
    public SyncDto.Response sync(UUID userId, SyncDto.Request req) {
        // 반영 "전" 시각을 커서로: 이번에 반영한 항목은 다음 동기화 때 한 번 더 내려가지만(무해) 누락은 없다
        Instant serverTime = Instant.now();
        List<UUID> rejected = new ArrayList<>();

        Map<UUID, Todo> todoOut = new LinkedHashMap<>();
        for (SyncDto.TodoItem in : orEmpty(req.todos())) {
            applyTodo(userId, in, rejected, todoOut);
        }
        Map<UUID, Schedule> scheduleOut = new LinkedHashMap<>();
        for (SyncDto.ScheduleItem in : orEmpty(req.schedules())) {
            applySchedule(userId, in, rejected, scheduleOut);
        }
        todoRepository.flush();
        scheduleRepository.flush();

        Instant since = req.since() == null ? null : req.since().minusSeconds(SINCE_OVERLAP_SECONDS);
        List<Todo> changedTodos = since == null
                ? todoRepository.findByUserId(userId)
                : todoRepository.findByUserIdAndUpdatedAtAfter(userId, since);
        List<Schedule> changedSchedules = since == null
                ? scheduleRepository.findByUserId(userId)
                : scheduleRepository.findByUserIdAndUpdatedAtAfter(userId, since);
        changedTodos.forEach(t -> todoOut.put(t.getId(), t));
        changedSchedules.forEach(s -> scheduleOut.put(s.getId(), s));

        return new SyncDto.Response(
                serverTime,
                todoOut.values().stream().map(SyncDto.TodoItem::from).toList(),
                scheduleOut.values().stream().map(SyncDto.ScheduleItem::from).toList(),
                rejected);
    }

    private void applyTodo(UUID userId, SyncDto.TodoItem in, List<UUID> rejected, Map<UUID, Todo> out) {
        if (invalidTitle(in.title())) {
            rejected.add(in.id());
            return;
        }
        Optional<Todo> found = todoRepository.findById(in.id());
        if (found.isPresent() && !found.get().getUserId().equals(userId)) {
            rejected.add(in.id());
            return;
        }
        if (found.isPresent() && !isNewer(in.editedAt(), found.get())) {
            out.put(in.id(), found.get()); // 서버가 최신 → 서버 것을 내려보내 기기를 덮어쓴다
            return;
        }
        Todo todo = found.orElseGet(() -> new Todo(in.id(), userId));
        todo.applySync(in.title().strip(), Boolean.TRUE.equals(in.done()), in.dueDate(), in.priority(), in.memo());
        todo.applySyncMeta(Boolean.TRUE.equals(in.deleted()), in.editedAt());
        if (found.isEmpty()) {
            todo.initCreatedAt(in.createdAt() != null ? in.createdAt() : in.editedAt());
            todoRepository.save(todo);
        }
    }

    private void applySchedule(UUID userId, SyncDto.ScheduleItem in, List<UUID> rejected, Map<UUID, Schedule> out) {
        boolean allDay = Boolean.TRUE.equals(in.allDay());
        LocalDateTime start = in.startAt();
        LocalDateTime end = in.endAt() != null ? in.endAt() : start;
        boolean badRange = start != null && (allDay
                ? end.toLocalDate().isBefore(start.toLocalDate())
                : end.isBefore(start));
        if (invalidTitle(in.title()) || start == null || badRange) {
            rejected.add(in.id());
            return;
        }
        Optional<Schedule> found = scheduleRepository.findById(in.id());
        if (found.isPresent() && !found.get().getUserId().equals(userId)) {
            rejected.add(in.id());
            return;
        }
        if (found.isPresent() && !isNewer(in.editedAt(), found.get())) {
            out.put(in.id(), found.get());
            return;
        }
        Schedule schedule = found.orElseGet(() -> new Schedule(in.id(), userId));
        schedule.update(in.title().strip(), allDay, start, end, in.location(), in.memo());
        schedule.applySyncMeta(Boolean.TRUE.equals(in.deleted()), in.editedAt());
        if (found.isEmpty()) {
            schedule.initCreatedAt(in.createdAt() != null ? in.createdAt() : in.editedAt());
            scheduleRepository.save(schedule);
        }
    }

    private static boolean isNewer(Instant incoming, BaseEntity existing) {
        return incoming.isAfter(existing.getEditedAt());
    }

    private static boolean invalidTitle(String title) {
        return title == null || title.isBlank() || title.strip().length() > TITLE_MAX;
    }

    private static <T> List<T> orEmpty(List<T> list) {
        return list != null ? list : List.of();
    }
}
