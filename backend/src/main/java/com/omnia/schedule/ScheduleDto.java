package com.omnia.schedule;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.time.LocalDateTime;
import java.util.UUID;

public final class ScheduleDto {

    private ScheduleDto() {
    }

    /** endAt 생략 시 startAt 과 같은 것으로 처리 */
    public record Request(
            @NotBlank(message = "제목을 입력하세요.")
            @Size(max = 200)
            String title,
            Boolean allDay,
            @NotNull(message = "시작 일시를 입력하세요.")
            LocalDateTime startAt,
            LocalDateTime endAt,
            @Size(max = 200)
            String location,
            String memo
    ) {
        /** 생략 시 false (Jackson 3 는 primitive 에 null 매핑을 거부하므로 래퍼 타입 사용) */
        public boolean isAllDay() {
            return Boolean.TRUE.equals(allDay);
        }
    }

    public record Response(
            UUID id,
            String title,
            boolean allDay,
            LocalDateTime startAt,
            LocalDateTime endAt,
            String location,
            String memo,
            Instant createdAt,
            Instant updatedAt
    ) {
        public static Response from(Schedule s) {
            return new Response(s.getId(), s.getTitle(), s.isAllDay(), s.getStartAt(), s.getEndAt(),
                    s.getLocation(), s.getMemo(), s.getCreatedAt(), s.getUpdatedAt());
        }
    }
}
