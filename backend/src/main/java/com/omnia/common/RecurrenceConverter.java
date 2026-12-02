package com.omnia.common;

import jakarta.persistence.AttributeConverter;
import jakarta.persistence.Converter;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.stream.Collectors;

/**
 * 반복 규칙 ↔ 한 컬럼. 사람이 읽을 수 있는 형태:
 * {@code freq=WEEKLY;interval=1;days=1,3;until=2027-01-31;except=2026-12-10,2026-12-17;anchor=2026-12-01}
 * (days·until·except·anchor 는 값이 있을 때만)
 */
@Converter
public class RecurrenceConverter implements AttributeConverter<Recurrence, String> {

    @Override
    public String convertToDatabaseColumn(Recurrence r) {
        if (r == null) return null;
        List<String> parts = new ArrayList<>();
        parts.add("freq=" + r.freq());
        parts.add("interval=" + (r.interval() != null ? r.interval() : 1));
        if (r.weekdays() != null && !r.weekdays().isEmpty()) {
            parts.add("days=" + r.weekdays().stream().map(String::valueOf).collect(Collectors.joining(",")));
        }
        if (r.until() != null) parts.add("until=" + r.until());
        if (r.except() != null && !r.except().isEmpty()) {
            parts.add("except=" + r.except().stream().map(LocalDate::toString).collect(Collectors.joining(",")));
        }
        if (r.anchor() != null) parts.add("anchor=" + r.anchor());
        return String.join(";", parts);
    }

    @Override
    public Recurrence convertToEntityAttribute(String column) {
        if (column == null || column.isBlank()) return null;
        Recurrence.Freq freq = null;
        int interval = 1;
        List<Integer> days = List.of();
        LocalDate until = null;
        List<LocalDate> except = List.of();
        LocalDate anchor = null;
        for (String part : column.split(";")) {
            int eq = part.indexOf('=');
            if (eq < 0) continue;
            String key = part.substring(0, eq);
            String value = part.substring(eq + 1);
            switch (key) {
                case "freq" -> freq = Recurrence.Freq.valueOf(value);
                case "interval" -> interval = Integer.parseInt(value);
                case "days" -> days = split(value).stream().map(Integer::valueOf).toList();
                case "until" -> until = LocalDate.parse(value);
                case "except" -> except = split(value).stream().map(LocalDate::parse).toList();
                case "anchor" -> anchor = LocalDate.parse(value);
                default -> { }
            }
        }
        return freq == null ? null : new Recurrence(freq, interval, days, until, except, anchor);
    }

    private static List<String> split(String value) {
        return Arrays.stream(value.split(",")).filter(s -> !s.isBlank()).toList();
    }
}
