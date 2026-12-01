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
 * <ul>
 *   <li>id(UUID): 클라이언트(오프라인)에서도 생성할 수 있도록 UUID 사용</li>
 *   <li>updatedAt: 서버에 저장된 시각 → 동기화 시 "어디까지 받았는지" 커서</li>
 *   <li>editedAt: 사용자가 실제로 수정한 시각(기기 시각) → 충돌 시 마지막 수정 우선</li>
 *   <li>deleted: soft delete, 삭제 사실도 다른 기기로 전파해야 하므로 실제 삭제하지 않는다</li>
 * </ul>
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

    /** 기존 행 호환을 위해 nullable (null 이면 updatedAt 으로 간주) */
    @Column
    private Instant editedAt;

    @Column(nullable = false)
    private boolean deleted = false;

    protected BaseEntity() {
    }

    protected BaseEntity(UUID userId) {
        // id는 @PrePersist에서 부여 (id가 null이어야 Spring Data가 신규로 판단해 persist 한다)
        this.userId = userId;
    }

    /** 동기화로 들어온 신규 항목: 클라이언트가 만든 id 를 그대로 사용 */
    protected BaseEntity(UUID id, UUID userId) {
        this.id = id;
        this.userId = userId;
    }

    @PrePersist
    void onCreate() {
        if (id == null) {
            id = UUID.randomUUID();
        }
        Instant now = Instant.now();
        if (createdAt == null) {
            createdAt = now;
        }
        if (editedAt == null) {
            editedAt = now;
        }
        updatedAt = now;
    }

    @PreUpdate
    void onUpdate() {
        updatedAt = Instant.now();
    }

    /** REST API 로 수정할 때 */
    public void markEdited() {
        this.editedAt = Instant.now();
    }

    public void markDeleted() {
        this.deleted = true;
        markEdited();
    }

    /** 동기화: 기기에서 수정한 삭제 여부·수정 시각을 그대로 반영 */
    public void applySyncMeta(boolean deleted, Instant editedAt) {
        this.deleted = deleted;
        this.editedAt = editedAt;
    }

    /** 동기화로 생성되는 항목의 생성 시각 (저장 전에만 의미 있음) */
    public void initCreatedAt(Instant createdAt) {
        if (this.createdAt == null) {
            this.createdAt = createdAt;
        }
    }

    public UUID getId() { return id; }
    public UUID getUserId() { return userId; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public Instant getEditedAt() { return editedAt != null ? editedAt : updatedAt; }
    public boolean isDeleted() { return deleted; }
}
