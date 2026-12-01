package com.omnia.note;

import jakarta.persistence.AttributeConverter;
import jakarta.persistence.Converter;

import java.util.Arrays;
import java.util.List;

/** 태그 목록 ↔ 한 컬럼(줄바꿈 구분). 태그 안에는 줄바꿈이 들어갈 수 없다. */
@Converter
public class TagsConverter implements AttributeConverter<List<String>, String> {

    private static final String SEP = "\n";

    @Override
    public String convertToDatabaseColumn(List<String> tags) {
        return tags == null || tags.isEmpty() ? null : String.join(SEP, tags);
    }

    @Override
    public List<String> convertToEntityAttribute(String column) {
        if (column == null || column.isBlank()) {
            return List.of();
        }
        return Arrays.stream(column.split(SEP)).filter(s -> !s.isBlank()).toList();
    }
}
