package com.omnia.sync;

import com.omnia.assignment.Assignment;
import com.omnia.assignment.AssignmentStatus;
import com.omnia.assignment.ChecklistItem;
import com.omnia.common.Recurrence;
import com.omnia.note.Note;
import com.omnia.schedule.Schedule;
import com.omnia.todo.Priority;
import com.omnia.todo.Todo;
import com.omnia.todo.TodoStatus;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.List;
import java.util.UUID;

public final class SyncDto {

    private SyncDto() {
    }

    /** 모든 동기화 항목의 공통 메타 */
    public interface Item {
        UUID id();
        Boolean deleted();
        Instant createdAt();
        Instant editedAt();
    }

    /**
     * @param since 지난 동기화 응답의 serverTime (처음이면 null → 전체)
     *              나머지: 기기에서 변경된 항목 (삭제 포함). 생략 가능
     */
    public record Request(
            Instant since,
            List<@Valid TodoItem> todos,
            List<@Valid ScheduleItem> schedules,
            List<@Valid AssignmentItem> assignments,
            List<@Valid NoteItem> notes
    ) {
    }

    /**
     * @param serverTime 다음 동기화 때 since 로 보낼 값
     * @param rejected   검증 실패로 반영하지 않은 항목 id
     *                   나머지: 서버 기준 변경분 (+ 충돌에서 서버가 이긴 항목)
     */
    public record Response(
            Instant serverTime,
            List<TodoItem> todos,
            List<ScheduleItem> schedules,
            List<AssignmentItem> assignments,
            List<NoteItem> notes,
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
            Recurrence recurrence,
            Instant completedAt,
            Double sortOrder,
            List<String> tags,
            LocalTime dueTime,
            TodoStatus status,
            String result,
            List<ChecklistItem> checklist,
            Boolean deleted,
            Instant createdAt,
            @NotNull Instant editedAt,
            Instant updatedAt
    ) implements Item {
        public static TodoItem from(Todo t) {
            return new TodoItem(t.getId(), t.getTitle(), t.isDone(), t.getDueDate(), t.getPriority(), t.getMemo(),
                    t.getRecurrence(), t.getCompletedAt(), t.getSortOrder(), t.getTags(),
                    t.getDueTime(), t.getStatus(), t.getResult(), t.getChecklist(),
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
            Recurrence recurrence,
            Boolean deleted,
            Instant createdAt,
            @NotNull Instant editedAt,
            Instant updatedAt
    ) implements Item {
        public static ScheduleItem from(Schedule s) {
            return new ScheduleItem(s.getId(), s.getTitle(), s.isAllDay(), s.getStartAt(), s.getEndAt(),
                    s.getLocation(), s.getMemo(), s.getRecurrence(), s.isDeleted(), s.getCreatedAt(), s.getEditedAt(), s.getUpdatedAt());
        }
    }

    public record AssignmentItem(
            @NotNull UUID id,
            String title,
            String requester,
            LocalDate assignedDate,
            LocalDate dueDate,
            LocalTime dueTime,
            AssignmentStatus status,
            Priority priority,
            String instructions,
            String result,
            List<ChecklistItem> checklist,
            Instant completedAt,
            List<String> tags,
            Boolean deleted,
            Instant createdAt,
            @NotNull Instant editedAt,
            Instant updatedAt
    ) implements Item {
        public static AssignmentItem from(Assignment a) {
            return new AssignmentItem(a.getId(), a.getTitle(), a.getRequester(), a.getAssignedDate(), a.getDueDate(),
                    a.getDueTime(), a.getStatus(), a.getPriority(), a.getInstructions(), a.getResult(), a.getChecklist(),
                    a.getCompletedAt(), a.getTags(),
                    a.isDeleted(), a.getCreatedAt(), a.getEditedAt(), a.getUpdatedAt());
        }
    }

    public record NoteItem(
            @NotNull UUID id,
            String title,
            String content,
            Boolean pinned,
            List<String> tags,
            List<String> links,
            Boolean deleted,
            Instant createdAt,
            @NotNull Instant editedAt,
            Instant updatedAt
    ) implements Item {
        public static NoteItem from(Note n) {
            return new NoteItem(n.getId(), n.getTitle(), n.getContent(), n.isPinned(), n.getTags(), n.getLinks(),
                    n.isDeleted(), n.getCreatedAt(), n.getEditedAt(), n.getUpdatedAt());
        }
    }
}
