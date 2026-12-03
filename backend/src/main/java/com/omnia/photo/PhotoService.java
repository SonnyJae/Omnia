package com.omnia.photo;

import com.omnia.common.BadRequestException;
import com.omnia.common.NotFoundException;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;

@Service
public class PhotoService {

    static final int MAX_BYTES = 5 * 1024 * 1024;
    private static final Duration UNUSED_GRACE = Duration.ofDays(1);

    private final PhotoRepository repository;

    public PhotoService(PhotoRepository repository) {
        this.repository = repository;
    }

    /** 서버에 없는 사진들 */
    @Transactional(readOnly = true)
    public List<UUID> missing(UUID userId, List<UUID> ids) {
        if (ids.isEmpty()) return List.of();
        Set<UUID> existing = new HashSet<>(repository.findExistingIds(userId, ids));
        return ids.stream().distinct().filter(id -> !existing.contains(id)).toList();
    }

    @Transactional
    public void save(UUID userId, UUID id, byte[] data) {
        boolean jpeg = data.length > 3 && (data[0] & 0xFF) == 0xFF && (data[1] & 0xFF) == 0xD8 && (data[2] & 0xFF) == 0xFF;
        if (!jpeg || data.length > MAX_BYTES) throw new BadRequestException("5MB 이하의 JPEG 사진만 올릴 수 있습니다.");
        if (!repository.existsById(id)) repository.save(new Photo(id, userId, data));
    }

    @Transactional(readOnly = true)
    public byte[] get(UUID userId, UUID id) {
        return repository.findByIdAndUserId(id, userId)
                .orElseThrow(() -> new NotFoundException("사진을 찾을 수 없습니다."))
                .getData();
    }

    /** 하루 한 번: 메모에서 빠졌거나 완전히 삭제된 메모의 사진 정리 */
    @Scheduled(initialDelayString = "PT1H", fixedDelayString = "P1D")
    @Transactional
    public void deleteUnused() {
        repository.deleteUnused(Instant.now().minus(UNUSED_GRACE));
    }
}
