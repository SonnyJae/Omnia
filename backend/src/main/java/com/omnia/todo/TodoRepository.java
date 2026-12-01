package com.omnia.todo;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface TodoRepository extends JpaRepository<Todo, UUID> {

    List<Todo> findByUserIdAndDeletedFalseOrderByDoneAscDueDateAscCreatedAtDesc(UUID userId);

    Optional<Todo> findByIdAndUserIdAndDeletedFalse(UUID id, UUID userId);
}
