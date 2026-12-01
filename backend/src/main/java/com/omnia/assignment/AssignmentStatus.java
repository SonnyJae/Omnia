package com.omnia.assignment;

/** 업무 지시 진행 상태: 접수 → 진행중 → 완료 (+ 보류) */
public enum AssignmentStatus {
    RECEIVED, IN_PROGRESS, ON_HOLD, DONE
}
