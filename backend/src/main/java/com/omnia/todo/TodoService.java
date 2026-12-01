package com.omnia.todo;

import com.omnia.common.NotFoundException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.UUID;

@Service
@Transactional(readOnly = true)
public class TodoService {

    private final TodoRepository repository;

    public TodoService(TodoRepository repository) {
        this.repository = repository;
    }

    public List<TodoDto.Response> list(UUID userId) {
        return repository.findByUserIdAndDeletedFalseOrderByDoneAscDueDateAscCreatedAtDesc(userId)
                .stream().map(TodoDto.Response::from).toList();
    }

    public TodoDto.Response get(UUID userId, UUID id) {
        return TodoDto.Response.from(find(userId, id));
    }

    @Transactional
    public TodoDto.Response create(UUID userId, TodoDto.Request req) {
        Todo todo = new Todo(userId, req.title(), req.dueDate(), req.priority(), req.memo());
        return TodoDto.Response.from(repository.saveAndFlush(todo));
    }

    @Transactional
    public TodoDto.Response update(UUID userId, UUID id, TodoDto.Request req) {
        Todo todo = find(userId, id);
        todo.update(req.title(), req.dueDate(), req.priority(), req.memo());
        todo.markEdited();
        return TodoDto.Response.from(repository.saveAndFlush(todo));
    }

    @Transactional
    public TodoDto.Response toggle(UUID userId, UUID id) {
        Todo todo = find(userId, id);
        todo.toggleDone();
        todo.markEdited();
        return TodoDto.Response.from(repository.saveAndFlush(todo));
    }

    @Transactional
    public void delete(UUID userId, UUID id) {
        find(userId, id).markDeleted();
    }

    private Todo find(UUID userId, UUID id) {
        return repository.findByIdAndUserIdAndDeletedFalse(id, userId)
                .orElseThrow(() -> new NotFoundException("할 일을 찾을 수 없습니다: " + id));
    }
}
