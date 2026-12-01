package com.omnia.schedule;

import com.omnia.common.BadRequestException;
import com.omnia.common.NotFoundException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

@Service
@Transactional(readOnly = true)
public class ScheduleService {

    private final ScheduleRepository repository;

    public ScheduleService(ScheduleRepository repository) {
        this.repository = repository;
    }

    /** from ~ to (양 끝 날짜 포함) 기간에 걸친 일정 */
    public List<ScheduleDto.Response> list(UUID userId, LocalDate from, LocalDate to) {
        if (to.isBefore(from)) {
            throw new BadRequestException("조회 종료일이 시작일보다 빠릅니다.");
        }
        return repository.findOverlapping(userId, from.atStartOfDay(), to.plusDays(1).atStartOfDay())
                .stream().map(ScheduleDto.Response::from).toList();
    }

    public ScheduleDto.Response get(UUID userId, UUID id) {
        return ScheduleDto.Response.from(find(userId, id));
    }

    @Transactional
    public ScheduleDto.Response create(UUID userId, ScheduleDto.Request req) {
        Schedule schedule = new Schedule(userId, req.title(), req.isAllDay(), req.startAt(), endAt(req),
                req.location(), req.memo());
        return ScheduleDto.Response.from(repository.saveAndFlush(schedule));
    }

    @Transactional
    public ScheduleDto.Response update(UUID userId, UUID id, ScheduleDto.Request req) {
        Schedule schedule = find(userId, id);
        schedule.update(req.title(), req.isAllDay(), req.startAt(), endAt(req), req.location(), req.memo());
        schedule.markEdited();
        return ScheduleDto.Response.from(repository.saveAndFlush(schedule));
    }

    @Transactional
    public void delete(UUID userId, UUID id) {
        find(userId, id).markDeleted();
    }

    /** endAt 기본값 처리 + 시작보다 빠른지 검증 (하루 종일 일정은 날짜 단위로 비교) */
    private static LocalDateTime endAt(ScheduleDto.Request req) {
        LocalDateTime end = req.endAt() != null ? req.endAt() : req.startAt();
        boolean invalid = req.isAllDay()
                ? end.toLocalDate().isBefore(req.startAt().toLocalDate())
                : end.isBefore(req.startAt());
        if (invalid) {
            throw new BadRequestException("종료 일시가 시작 일시보다 빠릅니다.");
        }
        return end;
    }

    private Schedule find(UUID userId, UUID id) {
        return repository.findByIdAndUserIdAndDeletedFalse(id, userId)
                .orElseThrow(() -> new NotFoundException("일정을 찾을 수 없습니다: " + id));
    }
}
