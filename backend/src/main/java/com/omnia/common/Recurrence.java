package com.omnia.common;

import java.time.LocalDate;
import java.util.List;

/**
 * 반복 규칙 (일정·할 일 공통). 펼치기(날짜 계산)는 기기에서 하고 서버는 저장·검증만 한다.
 *
 * @param freq     반복 단위
 * @param interval N 단위마다 (1~99, 생략 시 1)
 * @param weekdays WEEKLY 일 때 요일 (0=일 ~ 6=토). 비면 시작일의 요일
 * @param until    이 날짜까지 (포함). null 이면 끝없음
 * @param except   건너뛸 날짜 (일정에서 '이 날만 삭제')
 * @param anchor   회차 계산 기준일. 할 일은 완료 때마다 다음 회차가 새로 생기므로 첫 마감일을 기억해
 *                 '매월 31일' 이 2월(28일) 이후 28일로 밀리지 않게 한다. null 이면 항목 자신의 날짜
 */
public record Recurrence(Freq freq, Integer interval, List<Integer> weekdays, LocalDate until, List<LocalDate> except,
                         LocalDate anchor) {

    public enum Freq { DAILY, WEEKLY, MONTHLY, YEARLY }

    public static final int INTERVAL_MAX = 99;
    public static final int EXCEPT_MAX = 1000;

    /** null(반복 없음)은 유효 */
    public static boolean isValid(Recurrence r) {
        if (r == null) return true;
        if (r.freq == null) return false;
        if (r.interval != null && (r.interval < 1 || r.interval > INTERVAL_MAX)) return false;
        if (r.weekdays != null && r.weekdays.stream().anyMatch(d -> d == null || d < 0 || d > 6)) return false;
        return r.except == null || (r.except.size() <= EXCEPT_MAX && r.except.stream().noneMatch(d -> d == null));
    }

    /** 기본값 채우고 정렬·중복 제거 (isValid 통과한 값에만 호출) */
    public static Recurrence normalize(Recurrence r) {
        if (r == null) return null;
        List<Integer> days = r.freq == Freq.WEEKLY && r.weekdays != null
                ? r.weekdays.stream().distinct().sorted().toList()
                : List.of();
        List<LocalDate> except = r.except != null ? r.except.stream().distinct().sorted().toList() : List.of();
        return new Recurrence(r.freq, r.interval != null ? r.interval : 1, days, r.until, except, r.anchor);
    }
}
