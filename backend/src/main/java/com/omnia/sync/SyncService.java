package com.omnia.sync;

import com.omnia.assignment.Assignment;
import com.omnia.assignment.AssignmentRepository;
import com.omnia.common.BaseEntity;
import com.omnia.common.Recurrence;
import com.omnia.common.SyncRepository;
import com.omnia.note.Note;
import com.omnia.note.NoteRepository;
import com.omnia.schedule.Schedule;
import com.omnia.schedule.ScheduleRepository;
import com.omnia.todo.Todo;
import com.omnia.todo.TodoRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.function.BiFunction;
import java.util.function.Function;

/**
 * 기기 ↔ 서버 동기화.
 * <ol>
 *   <li>기기 변경분 반영: 같은 항목이면 editedAt(실제 수정 시각)이 더 늦은 쪽이 이긴다</li>
 *   <li>since 이후 서버에서 바뀐 항목(삭제 포함) + 충돌에서 서버가 이긴 항목을 돌려준다</li>
 * </ol>
 */
@Service
public class SyncService {

    /** DB 시각 정밀도(마이크로초) 반올림 등으로 경계 항목을 놓치지 않도록 약간 겹쳐서 조회 (중복은 기기에서 무해) */
    private static final long SINCE_OVERLAP_SECONDS = 1;
    private static final int TITLE_MAX = 200;
    private static final int REQUESTER_MAX = 100;

    private final TodoRepository todoRepository;
    private final ScheduleRepository scheduleRepository;
    private final AssignmentRepository assignmentRepository;
    private final NoteRepository noteRepository;

    public SyncService(TodoRepository todoRepository, ScheduleRepository scheduleRepository,
                       AssignmentRepository assignmentRepository, NoteRepository noteRepository) {
        this.todoRepository = todoRepository;
        this.scheduleRepository = scheduleRepository;
        this.assignmentRepository = assignmentRepository;
        this.noteRepository = noteRepository;
    }

    @Transactional
    public SyncDto.Response sync(UUID userId, SyncDto.Request req) {
        // 반영 "전" 시각을 커서로: 이번에 반영한 항목은 다음 동기화 때 한 번 더 내려가지만(무해) 누락은 없다
        Instant serverTime = Instant.now();
        Instant since = req.since() == null ? null : req.since().minusSeconds(SINCE_OVERLAP_SECONDS);
        List<UUID> rejected = new ArrayList<>();

        List<SyncDto.TodoItem> todos = new Kind<>(todoRepository, Todo::new, SyncDto.TodoItem::from)
                .run(userId, req.todos(), since, rejected, (in, t) -> {
                    if (invalidText(in.title(), TITLE_MAX) || !Recurrence.isValid(in.recurrence())) return false;
                    t.applySync(in.title().strip(), Boolean.TRUE.equals(in.done()), in.dueDate(), in.priority(), in.memo(),
                            in.recurrence());
                    t.setCompletedAt(in.completedAt());
                    t.setSortOrder(in.sortOrder());
                    t.setTags(in.tags());
                    // 자세히 항목이 없는 요청 = 이 기능 이전 앱 → 서버에 있는 값을 지우지 않고 둔다
                    if (in.checklist() != null) {
                        t.applyDetails(in.dueTime(), in.status(), in.result(), in.checklist());
                    }
                    return true;
                });

        List<SyncDto.ScheduleItem> schedules = new Kind<>(scheduleRepository, Schedule::new, SyncDto.ScheduleItem::from)
                .run(userId, req.schedules(), since, rejected, (in, s) -> {
                    boolean allDay = Boolean.TRUE.equals(in.allDay());
                    LocalDateTime start = in.startAt();
                    if (invalidText(in.title(), TITLE_MAX) || start == null || !Recurrence.isValid(in.recurrence())) return false;
                    LocalDateTime end = in.endAt() != null ? in.endAt() : start;
                    boolean badRange = allDay ? end.toLocalDate().isBefore(start.toLocalDate()) : end.isBefore(start);
                    if (badRange) return false;
                    s.update(in.title().strip(), allDay, start, end, in.location(), in.memo());
                    s.setRecurrence(in.recurrence());
                    return true;
                });

        List<SyncDto.AssignmentItem> assignments = new Kind<>(assignmentRepository, Assignment::new, SyncDto.AssignmentItem::from)
                .run(userId, req.assignments(), since, rejected, (in, a) -> {
                    if (invalidText(in.title(), TITLE_MAX) || invalidText(in.requester(), REQUESTER_MAX)
                            || in.assignedDate() == null) return false;
                    a.update(in.title().strip(), in.requester().strip(), in.assignedDate(), in.dueDate(), in.dueTime(),
                            in.status(), in.priority(), in.instructions(), in.result(), in.checklist());
                    a.setCompletedAt(in.completedAt());
                    a.setTags(in.tags());
                    return true;
                });

        List<SyncDto.NoteItem> notes = new Kind<>(noteRepository, Note::new, SyncDto.NoteItem::from)
                .run(userId, req.notes(), since, rejected, (in, n) -> {
                    // 제목·내용 둘 다 비어 있는 메모는 거부
                    boolean emptyTitle = in.title() == null || in.title().isBlank();
                    boolean emptyContent = in.content() == null || in.content().isBlank();
                    if ((emptyTitle && emptyContent) || (!emptyTitle && in.title().strip().length() > TITLE_MAX)) return false;
                    n.update(emptyTitle ? null : in.title().strip(), in.content(), Boolean.TRUE.equals(in.pinned()), in.tags());
                    n.setLinks(in.links());
                    return true;
                });

        return new SyncDto.Response(serverTime, todos, schedules, assignments, notes, rejected);
    }

    private static boolean invalidText(String s, int max) {
        return s == null || s.isBlank() || s.strip().length() > max;
    }

    /** 항목 종류별 동기화 절차 (반영 → 변경분 조회) */
    private record Kind<E extends BaseEntity, I extends SyncDto.Item>(
            SyncRepository<E> repo,
            BiFunction<UUID, UUID, E> factory,
            Function<E, I> toItem
    ) {
        /**
         * @param fill 검증 후 엔티티에 필드 반영. 검증 실패면 false (엔티티는 건드리지 않음)
         */
        List<I> run(UUID userId, List<I> incoming, Instant since, List<UUID> rejected, BiFunctionBool<I, E> fill) {
            Map<UUID, E> out = new LinkedHashMap<>();
            for (I in : incoming != null ? incoming : List.<I>of()) {
                apply(userId, in, rejected, out, fill);
            }
            repo.flush();
            List<E> changed = since == null ? repo.findByUserId(userId) : repo.findByUserIdAndUpdatedAtAfter(userId, since);
            changed.forEach(e -> out.put(e.getId(), e));
            return out.values().stream().map(toItem).toList();
        }

        private void apply(UUID userId, I in, List<UUID> rejected, Map<UUID, E> out, BiFunctionBool<I, E> fill) {
            Optional<E> found = repo.findById(in.id());
            if (found.isPresent() && !found.get().getUserId().equals(userId)) {
                rejected.add(in.id());
                return;
            }
            if (found.isPresent() && !in.editedAt().isAfter(found.get().getEditedAt())) {
                out.put(in.id(), found.get()); // 서버가 최신 → 서버 것을 내려보내 기기를 덮어쓴다
                return;
            }
            E entity = found.orElseGet(() -> factory.apply(in.id(), userId));
            if (!fill.apply(in, entity)) {
                rejected.add(in.id());
                return;
            }
            entity.applySyncMeta(Boolean.TRUE.equals(in.deleted()), in.editedAt());
            if (found.isEmpty()) {
                entity.initCreatedAt(in.createdAt() != null ? in.createdAt() : in.editedAt());
                repo.save(entity);
            }
        }
    }

    @FunctionalInterface
    private interface BiFunctionBool<A, B> {
        boolean apply(A a, B b);
    }
}
