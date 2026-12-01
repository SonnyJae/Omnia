package com.omnia.todo;

import com.omnia.common.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Table;

import java.time.LocalDate;
import java.util.UUID;

@Entity
@Table(name = "todo")
public class Todo extends BaseEntity {

    @Column(nullable = false, length = 200)
    private String title;

    @Column(nullable = false)
    private boolean done = false;

    private LocalDate dueDate;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10)
    private Priority priority = Priority.MEDIUM;

    /** 마크다운 메모 */
    @Column(columnDefinition = "TEXT")
    private String memo;

    protected Todo() {
    }

    public Todo(UUID userId, String title, LocalDate dueDate, Priority priority, String memo) {
        super(userId);
        update(title, dueDate, priority, memo);
    }

    public void update(String title, LocalDate dueDate, Priority priority, String memo) {
        this.title = title;
        this.dueDate = dueDate;
        this.priority = priority != null ? priority : Priority.MEDIUM;
        this.memo = memo;
    }

    public void toggleDone() {
        this.done = !this.done;
    }

    public String getTitle() { return title; }
    public boolean isDone() { return done; }
    public LocalDate getDueDate() { return dueDate; }
    public Priority getPriority() { return priority; }
    public String getMemo() { return memo; }
}
