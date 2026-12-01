package com.omnia.todo;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

public final class TodoDto {

    private TodoDto() {
    }

    public record Request(
            @NotBlank(message = "제목을 입력하세요.")
            @Size(max = 200)
            String title,
            LocalDate dueDate,
            Priority priority,
            String memo
    ) {
    }

    public record Response(
            UUID id,
            String title,
            boolean done,
            LocalDate dueDate,
            Priority priority,
            String memo,
            Instant createdAt,
            Instant updatedAt
    ) {
        public static Response from(Todo t) {
            return new Response(t.getId(), t.getTitle(), t.isDone(), t.getDueDate(),
                    t.getPriority(), t.getMemo(), t.getCreatedAt(), t.getUpdatedAt());
        }
    }
}
