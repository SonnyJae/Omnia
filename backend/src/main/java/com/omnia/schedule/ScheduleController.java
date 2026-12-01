package com.omnia.schedule;

import com.omnia.common.CurrentUser;
import jakarta.validation.Valid;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/schedules")
public class ScheduleController {

    private final ScheduleService service;

    public ScheduleController(ScheduleService service) {
        this.service = service;
    }

    /** 예: /api/schedules?from=2026-12-01&to=2026-12-31 (양 끝 날짜 포함) */
    @GetMapping
    public List<ScheduleDto.Response> list(
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        return service.list(CurrentUser.ID, from, to);
    }

    @GetMapping("/{id}")
    public ScheduleDto.Response get(@PathVariable UUID id) {
        return service.get(CurrentUser.ID, id);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public ScheduleDto.Response create(@Valid @RequestBody ScheduleDto.Request req) {
        return service.create(CurrentUser.ID, req);
    }

    @PutMapping("/{id}")
    public ScheduleDto.Response update(@PathVariable UUID id, @Valid @RequestBody ScheduleDto.Request req) {
        return service.update(CurrentUser.ID, id, req);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable UUID id) {
        service.delete(CurrentUser.ID, id);
    }
}
