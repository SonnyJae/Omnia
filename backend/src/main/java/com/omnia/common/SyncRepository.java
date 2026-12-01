package com.omnia.common;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.repository.NoRepositoryBean;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** 동기화 대상 항목 공통 조회 (삭제된 항목 포함) */
@NoRepositoryBean
public interface SyncRepository<E extends BaseEntity> extends JpaRepository<E, UUID> {

    List<E> findByUserId(UUID userId);

    List<E> findByUserIdAndUpdatedAtAfter(UUID userId, Instant since);
}
