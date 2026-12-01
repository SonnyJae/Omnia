package com.omnia.schedule;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.time.Instant;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ScheduleRepository extends JpaRepository<Schedule, UUID> {

    /** [from, to) 기간과 겹치는 일정: 시작이 to 이전이고, 끝이 from 이후(포함) */
    @Query("""
            select s from Schedule s
            where s.userId = :userId and s.deleted = false
              and s.startAt < :to and s.endAt >= :from
            order by s.startAt asc, s.allDay desc, s.createdAt asc
            """)
    List<Schedule> findOverlapping(UUID userId, LocalDateTime from, LocalDateTime to);

    Optional<Schedule> findByIdAndUserIdAndDeletedFalse(UUID id, UUID userId);

    /** 동기화: 삭제된 항목 포함 */
    List<Schedule> findByUserId(UUID userId);

    List<Schedule> findByUserIdAndUpdatedAtAfter(UUID userId, Instant since);
}
