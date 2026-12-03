package com.omnia.photo;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface PhotoRepository extends JpaRepository<Photo, UUID> {

    Optional<Photo> findByIdAndUserId(UUID id, UUID userId);

    @Query("select p.id from Photo p where p.userId = :userId and p.id in :ids")
    List<UUID> findExistingIds(UUID userId, Collection<UUID> ids);

    /** 어떤 메모에도 없는 사진 지우기 (before: 방금 올린 사진은 메모가 아직 안 올라왔을 수 있어 제외) */
    @Modifying
    @Query(value = """
            DELETE FROM photo WHERE created_at < :before AND NOT EXISTS (
                SELECT 1 FROM note n WHERE n.user_id = photo.user_id
                AND n.content LIKE CONCAT('%photo:', CAST(photo.id AS VARCHAR(36)), '%'))
            """, nativeQuery = true)
    int deleteUnused(Instant before);
}
