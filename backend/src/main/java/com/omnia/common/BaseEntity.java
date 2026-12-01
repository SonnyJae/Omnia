package com.omnia.common;

import jakarta.persistence.Column;
import jakarta.persistence.Id;
import jakarta.persistence.MappedSuperclass;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;

import java.time.Instant;
import java.util.UUID;

/**
 * 모든 수첩 항목의 공통 필드.
 * id(UUID) / updatedAt / deleted 는 이후 오프라인 병합·서버 동기화의 기준이 된다.
 */
@MappedSuperclass
public abstract class BaseEntity {

    @Id
    @Column(nullable = false, updatable = false)
    private UUID id;

    /** 로그인 붙기 전까지는 CurrentUser.ID 고정값 사용 */
    @Column(nullable = false, updatable = false)
    private UUID userId;

    @Column(nullable = false, updatable = false)
    private Instant createdAt;

    @Column(nullable = false)
    private Instant updatedAt;

    /** soft delete: 동기화 시 "삭제됨"을 다른 기기로 전파하기 위해 실제 삭제하지 않는다 */
    @Column(nullable = false)
    private boolean deleted = false;

    protected BaseEntity() {
    }

    protected BaseEntity(UUID userId) {
        // id는 @PrePersist에서 부여 (id가 null이어야 Spring Data가 신규로 판단해 persist 한다)
        this.userId = userId;
    }

    @PrePersist
    void onCreate() {
        if (id == null) {
            id = UUID.randomUUID();
        }
        Instant now = Instant.now();
        createdAt = now;
        updatedAt = now;
    }

    @PreUpdate
    void onUpdate() {
        updatedAt = Instant.now();
    }

    public void markDeleted() {
        this.deleted = true;
    }

    public UUID getId() { return id; }
    public UUID getUserId() { return userId; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public boolean isDeleted() { return deleted; }
}
