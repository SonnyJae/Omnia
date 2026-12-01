package com.omnia.todo;

import com.omnia.common.CurrentUser;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/todos")
public class TodoController {

    private final TodoService service;

    public TodoController(TodoService service) {
        this.service = service;
    }

    @GetMapping
    public List<TodoDto.Response> list() {
        return service.list(CurrentUser.ID);
    }

    @GetMapping("/{id}")
    public TodoDto.Response get(@PathVariable UUID id) {
        return service.get(CurrentUser.ID, id);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public TodoDto.Response create(@Valid @RequestBody TodoDto.Request req) {
        return service.create(CurrentUser.ID, req);
    }

    @PutMapping("/{id}")
    public TodoDto.Response update(@PathVariable UUID id, @Valid @RequestBody TodoDto.Request req) {
        return service.update(CurrentUser.ID, id, req);
    }

    @PatchMapping("/{id}/toggle")
    public TodoDto.Response toggle(@PathVariable UUID id) {
        return service.toggle(CurrentUser.ID, id);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable UUID id) {
        service.delete(CurrentUser.ID, id);
    }
}
