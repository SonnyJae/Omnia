package com.omnia.sync;

import com.omnia.schedule.Schedule;
import com.omnia.todo.Priority;
import com.omnia.todo.Todo;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

public final class SyncDto {

    private SyncDto() {
    }

    /**
     * @param since     지난 동기화 응답의 serverTime (처음이면 null → 전체)
     * @param todos     기기에서 변경된 할 일 (삭제 포함)
     * @param schedules 기기에서 변경된 일정 (삭제 포함)
     */
    public record Request(
            Instant since,
            List<@Valid TodoItem> todos,
            List<@Valid ScheduleItem> schedules
    ) {
    }

    /**
     * @param serverTime 다음 동기화 때 since 로 보낼 값
     * @param todos      서버 기준 변경분 (+ 충돌에서 서버가 이긴 항목)
     * @param rejected   검증 실패로 반영하지 않은 항목 id
     */
    public record Response(
            Instant serverTime,
            List<TodoItem> todos,
            List<ScheduleItem> schedules,
            List<UUID> rejected
    ) {
    }

    public record TodoItem(
            @NotNull UUID id,
            String title,
            Boolean done,
            LocalDate dueDate,
            Priority priority,
            String memo,
            Boolean deleted,
            Instant createdAt,
            @NotNull Instant editedAt,
            Instant updatedAt
    ) {
        public static TodoItem from(Todo t) {
            return new TodoItem(t.getId(), t.getTitle(), t.isDone(), t.getDueDate(), t.getPriority(), t.getMemo(),
                    t.isDeleted(), t.getCreatedAt(), t.getEditedAt(), t.getUpdatedAt());
        }
    }

    public record ScheduleItem(
            @NotNull UUID id,
            String title,
            Boolean allDay,
            LocalDateTime startAt,
            LocalDateTime endAt,
            String location,
            String memo,
            Boolean deleted,
            Instant createdAt,
            @NotNull Instant editedAt,
            Instant updatedAt
    ) {
        public static ScheduleItem from(Schedule s) {
            return new ScheduleItem(s.getId(), s.getTitle(), s.isAllDay(), s.getStartAt(), s.getEndAt(),
                    s.getLocation(), s.getMemo(), s.isDeleted(), s.getCreatedAt(), s.getEditedAt(), s.getUpdatedAt());
        }
    }
}
