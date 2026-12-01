package com.omnia.todo;

import com.omnia.common.SyncRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface TodoRepository extends SyncRepository<Todo> {

    List<Todo> findByUserIdAndDeletedFalseOrderByDoneAscDueDateAscCreatedAtDesc(UUID userId);

    Optional<Todo> findByIdAndUserIdAndDeletedFalse(UUID id, UUID userId);
}
