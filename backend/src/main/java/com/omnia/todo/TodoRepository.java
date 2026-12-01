package com.omnia.todo;

import org.springframework.data.jpa.repository.JpaRepository;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface TodoRepository extends JpaRepository<Todo, UUID> {

    List<Todo> findByUserIdAndDeletedFalseOrderByDoneAscDueDateAscCreatedAtDesc(UUID userId);

    Optional<Todo> findByIdAndUserIdAndDeletedFalse(UUID id, UUID userId);

    /** 동기화: 삭제된 항목 포함 */
    List<Todo> findByUserId(UUID userId);

    List<Todo> findByUserIdAndUpdatedAtAfter(UUID userId, Instant since);
}
