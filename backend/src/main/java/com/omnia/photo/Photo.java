package com.omnia.photo;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;
import java.util.UUID;

/** 메모에 넣은 사진 (JPEG). id 는 기기가 만들고, 내용은 바뀌지 않는다 */
@Entity
@Table(name = "photo")
public class Photo {

    @Id
    private UUID id;

    @Column(nullable = false, updatable = false)
    private UUID userId;

    @Column(nullable = false, updatable = false)
    private Instant createdAt;

    @Column(nullable = false, updatable = false)
    private byte[] data;

    protected Photo() {
    }

    public Photo(UUID id, UUID userId, byte[] data) {
        this.id = id;
        this.userId = userId;
        this.data = data;
        this.createdAt = Instant.now();
    }

    public byte[] getData() { return data; }
}
