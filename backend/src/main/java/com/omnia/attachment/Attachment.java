package com.omnia.attachment;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;
import java.util.UUID;

/** 메모에 넣은 파일의 원본. 이름은 메모 글에 있고, id 는 기기가 만들며 내용은 바뀌지 않는다 */
@Entity
@Table(name = "attachment")
public class Attachment {

    @Id
    private UUID id;

    @Column(nullable = false, updatable = false)
    private UUID userId;

    @Column(nullable = false, updatable = false)
    private Instant createdAt;

    @Column(nullable = false, updatable = false)
    private byte[] data;

    protected Attachment() {
    }

    public Attachment(UUID id, UUID userId, byte[] data) {
        this.id = id;
        this.userId = userId;
        this.data = data;
        this.createdAt = Instant.now();
    }

    public byte[] getData() { return data; }
}
