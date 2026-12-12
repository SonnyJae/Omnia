package com.omnia.todo;

import com.omnia.assignment.Assignment;
import com.omnia.assignment.ChecklistConverter;
import com.omnia.assignment.ChecklistItem;
import com.omnia.common.BaseEntity;
import com.omnia.common.Recurrence;
import com.omnia.common.RecurrenceConverter;
import com.omnia.note.Note;
import com.omnia.note.TagsConverter;
import jakarta.persistence.Column;
import jakarta.persistence.Convert;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Table;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.Collection;
import java.util.List;
import java.util.UUID;

@Entity
@Table(name = "todo")
public class Todo extends BaseEntity {

    @Column(nullable = false, length = 200)
    private String title;

    @Column(nullable = false)
    private boolean done = false;

    /** 완료한 시각 (완료가 아니면 null) — 주간 리뷰용, 기기에서 정한다 */
    private Instant completedAt;

    /** 드래그로 정한 순서 (작을수록 위). null = 직접 정렬 전 */
    private Double sortOrder;

    /** 태그 (프로젝트 등으로 묶기) */
    @Convert(converter = TagsConverter.class)
    @Column(columnDefinition = "TEXT")
    private List<String> tags = List.of();

    private LocalDate dueDate;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10)
    private Priority priority = Priority.MEDIUM;

    /** 마크다운 메모 */
    @Column(columnDefinition = "TEXT")
    private String memo;

    /** 반복 규칙 (마감일 기준). 완료하면 기기에서 다음 회차 할 일을 만든다 */
    @Convert(converter = RecurrenceConverter.class)
    @Column(columnDefinition = "TEXT")
    private Recurrence recurrence;

    /** 마감 시각 (선택, 마감일이 있을 때만) */
    private LocalTime dueTime;

    /** 진행 상태 (완료는 done). null = 대기 */
    @Enumerated(EnumType.STRING)
    @Column(length = 20)
    private TodoStatus status;

    /** 처리 결과 (마크다운) */
    @Column(columnDefinition = "TEXT")
    private String result;

    /** 하위 체크리스트 */
    @Convert(converter = ChecklistConverter.class)
    @Column(columnDefinition = "TEXT")
    private List<ChecklistItem> checklist = List.of();

    protected Todo() {
    }

    public Todo(UUID userId, String title, LocalDate dueDate, Priority priority, String memo) {
        super(userId);
        update(title, dueDate, priority, memo);
    }

    /** 동기화로 들어온 신규 항목 (필드는 applySync 로 채운다) */
    public Todo(UUID id, UUID userId) {
        super(id, userId);
    }

    public void applySync(String title, boolean done, LocalDate dueDate, Priority priority, String memo,
                          Recurrence recurrence) {
        update(title, dueDate, priority, memo);
        this.done = done;
        this.recurrence = dueDate != null ? Recurrence.normalize(recurrence) : null;
    }

    public void update(String title, LocalDate dueDate, Priority priority, String memo) {
        this.title = title;
        this.dueDate = dueDate;
        this.priority = priority != null ? priority : Priority.MEDIUM;
        this.memo = memo;
    }

    /** 자세히 항목: 마감 시각·상태·결과·체크리스트 */
    public void applyDetails(LocalTime dueTime, TodoStatus status, String result, List<ChecklistItem> checklist) {
        this.dueTime = dueDate != null ? dueTime : null;
        this.status = status == TodoStatus.TODO ? null : status;
        this.result = result;
        this.checklist = Assignment.normalize(checklist);
    }

    public void toggleDone() {
        this.done = !this.done;
    }

    public String getTitle() { return title; }
    public boolean isDone() { return done; }
    public LocalDate getDueDate() { return dueDate; }
    public Priority getPriority() { return priority; }
    public String getMemo() { return memo; }
    public Recurrence getRecurrence() { return recurrence; }
    public Instant getCompletedAt() { return completedAt; }
    public Double getSortOrder() { return sortOrder; }
    public List<String> getTags() { return tags; }
    public LocalTime getDueTime() { return dueTime; }
    public TodoStatus getStatus() { return status; }
    public String getResult() { return result; }
    public List<ChecklistItem> getChecklist() { return checklist; }

    public void setTags(Collection<String> tags) {
        this.tags = Note.normalize(tags);
    }

    public void setSortOrder(Double sortOrder) {
        this.sortOrder = sortOrder != null && Double.isFinite(sortOrder) ? sortOrder : null;
    }

    public void setCompletedAt(Instant completedAt) {
        this.completedAt = done ? completedAt : null;
    }
}
