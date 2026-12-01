package com.omnia.assignment;

import jakarta.persistence.AttributeConverter;
import jakarta.persistence.Converter;

import java.util.Arrays;
import java.util.List;
import java.util.stream.Collectors;

/**
 * 체크리스트 ↔ 한 컬럼. 한 줄에 하나씩 "[x] 텍스트" / "[ ] 텍스트" (사람이 읽을 수 있는 형태).
 * 항목 텍스트에는 줄바꿈이 들어갈 수 없다 (Assignment 에서 정규화).
 */
@Converter
public class ChecklistConverter implements AttributeConverter<List<ChecklistItem>, String> {

    private static final String DONE = "[x] ";
    private static final String TODO = "[ ] ";

    @Override
    public String convertToDatabaseColumn(List<ChecklistItem> items) {
        if (items == null || items.isEmpty()) {
            return null;
        }
        return items.stream()
                .map(i -> (i.done() ? DONE : TODO) + i.text())
                .collect(Collectors.joining("\n"));
    }

    @Override
    public List<ChecklistItem> convertToEntityAttribute(String column) {
        if (column == null || column.isBlank()) {
            return List.of();
        }
        return Arrays.stream(column.split("\n"))
                .filter(line -> line.length() > DONE.length())
                .map(line -> new ChecklistItem(line.substring(DONE.length()), line.startsWith(DONE)))
                .toList();
    }
}
