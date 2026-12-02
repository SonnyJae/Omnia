package com.omnia.note;

import com.omnia.common.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Convert;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;

import java.util.Collection;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.UUID;

/** 일반 메모 (마크다운), 태그로 분류 */
@Entity
@Table(name = "note")
public class Note extends BaseEntity {

    public static final int TAG_MAX = 30;

    @Column(length = 200)
    private String title;

    @Column(columnDefinition = "TEXT")
    private String content;

    @Column(nullable = false)
    private boolean pinned = false;

    @Convert(converter = TagsConverter.class)
    @Column(columnDefinition = "TEXT")
    private List<String> tags = List.of();

    protected Note() {
    }

    /** 동기화로 들어온 신규 항목 (필드는 update 로 채운다) */
    public Note(UUID id, UUID userId) {
        super(id, userId);
    }

    public void update(String title, String content, boolean pinned, Collection<String> tags) {
        this.title = title;
        this.content = content;
        this.pinned = pinned;
        this.tags = normalize(tags);
    }

    /** 앞뒤 공백·'#' 제거, 줄바꿈 제거, 빈 값·중복 제거, 길이 제한 */
    public static List<String> normalize(Collection<String> tags) {
        if (tags == null) {
            return List.of();
        }
        LinkedHashSet<String> out = new LinkedHashSet<>();
        for (String t : tags) {
            if (t == null) continue;
            String s = t.replaceAll("[\\r\\n]", " ").strip().replaceFirst("^#+", "").strip();
            if (!s.isEmpty()) {
                out.add(s.length() > TAG_MAX ? s.substring(0, TAG_MAX) : s);
            }
        }
        return List.copyOf(out);
    }

    public String getTitle() { return title; }
    public String getContent() { return content; }
    public boolean isPinned() { return pinned; }
    public List<String> getTags() { return tags; }
}
