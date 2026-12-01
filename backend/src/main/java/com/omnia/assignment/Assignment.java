package com.omnia.assignment;

import com.omnia.common.BaseEntity;
import com.omnia.todo.Priority;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Table;

import java.time.LocalDate;
import java.time.LocalTime;
import java.util.UUID;

/** 업무 지시: 누가(requester) 무엇을(title) 어떻게(instructions) 언제까지(due) 시켰는지 */
@Entity
@Table(name = "assignment")
public class Assignment extends BaseEntity {

    @Column(nullable = false, length = 200)
    private String title;

    /** 지시자 */
    @Column(nullable = false, length = 100)
    private String requester;

    /** 지시받은 날 */
    @Column(nullable = false)
    private LocalDate assignedDate;

    /** 기한 (선택). 시간은 선택 → 없으면 그날 중 */
    private LocalDate dueDate;

    private LocalTime dueTime;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private AssignmentStatus status = AssignmentStatus.RECEIVED;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10)
    private Priority priority = Priority.MEDIUM;

    /** 지시 내용 (마크다운) */
    @Column(columnDefinition = "TEXT")
    private String instructions;

    /** 처리 결과 (마크다운) */
    @Column(columnDefinition = "TEXT")
    private String result;

    protected Assignment() {
    }

    /** 동기화로 들어온 신규 항목 (필드는 update 로 채운다) */
    public Assignment(UUID id, UUID userId) {
        super(id, userId);
    }

    public void update(String title, String requester, LocalDate assignedDate, LocalDate dueDate, LocalTime dueTime,
                       AssignmentStatus status, Priority priority, String instructions, String result) {
        this.title = title;
        this.requester = requester;
        this.assignedDate = assignedDate;
        this.dueDate = dueDate;
        this.dueTime = dueDate != null ? dueTime : null;
        this.status = status != null ? status : AssignmentStatus.RECEIVED;
        this.priority = priority != null ? priority : Priority.MEDIUM;
        this.instructions = instructions;
        this.result = result;
    }

    public String getTitle() { return title; }
    public String getRequester() { return requester; }
    public LocalDate getAssignedDate() { return assignedDate; }
    public LocalDate getDueDate() { return dueDate; }
    public LocalTime getDueTime() { return dueTime; }
    public AssignmentStatus getStatus() { return status; }
    public Priority getPriority() { return priority; }
    public String getInstructions() { return instructions; }
    public String getResult() { return result; }
}
