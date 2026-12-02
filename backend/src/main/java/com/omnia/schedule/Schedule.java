package com.omnia.schedule;

import com.omnia.common.BaseEntity;
import com.omnia.common.Recurrence;
import com.omnia.common.RecurrenceConverter;
import jakarta.persistence.Column;
import jakarta.persistence.Convert;
import jakarta.persistence.Entity;
import jakarta.persistence.Index;
import jakarta.persistence.Table;

import java.time.LocalDateTime;
import java.util.UUID;

/**
 * 일정. 하루 종일(allDay) 일정은 startAt/endAt 의 날짜 부분만 의미가 있다 (시각은 00:00).
 * endAt 은 포함(inclusive) 기준: 12/1~12/3 하루 종일 일정이면 endAt = 12/3 00:00.
 */
@Entity
@Table(name = "schedule", indexes = @Index(name = "idx_schedule_user_start", columnList = "userId, startAt"))
public class Schedule extends BaseEntity {

    @Column(nullable = false, length = 200)
    private String title;

    @Column(nullable = false)
    private boolean allDay = false;

    @Column(nullable = false)
    private LocalDateTime startAt;

    @Column(nullable = false)
    private LocalDateTime endAt;

    @Column(length = 200)
    private String location;

    /** 마크다운 메모 */
    @Column(columnDefinition = "TEXT")
    private String memo;

    /** 반복 규칙 (startAt 기준). 회차 펼치기는 기기에서 한다 */
    @Convert(converter = RecurrenceConverter.class)
    @Column(columnDefinition = "TEXT")
    private Recurrence recurrence;

    protected Schedule() {
    }

    public Schedule(UUID userId, String title, boolean allDay, LocalDateTime startAt, LocalDateTime endAt,
                    String location, String memo) {
        super(userId);
        update(title, allDay, startAt, endAt, location, memo);
    }

    /** 동기화로 들어온 신규 항목 (필드는 update 로 채운다) */
    public Schedule(UUID id, UUID userId) {
        super(id, userId);
    }

    public void update(String title, boolean allDay, LocalDateTime startAt, LocalDateTime endAt,
                       String location, String memo) {
        this.title = title;
        this.allDay = allDay;
        this.startAt = allDay ? startAt.toLocalDate().atStartOfDay() : startAt;
        this.endAt = allDay ? endAt.toLocalDate().atStartOfDay() : endAt;
        this.location = location;
        this.memo = memo;
    }

    public String getTitle() { return title; }
    public boolean isAllDay() { return allDay; }
    public LocalDateTime getStartAt() { return startAt; }
    public LocalDateTime getEndAt() { return endAt; }
    public String getLocation() { return location; }
    public String getMemo() { return memo; }
    public Recurrence getRecurrence() { return recurrence; }

    public void setRecurrence(Recurrence recurrence) {
        this.recurrence = Recurrence.normalize(recurrence);
    }
}
