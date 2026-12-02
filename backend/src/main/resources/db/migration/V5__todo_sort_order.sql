-- 할 일 수동 순서 (드래그). null = 아직 직접 정렬하지 않음 → 기본 정렬(마감일·생성순)로 맨 위
ALTER TABLE todo ADD COLUMN sort_order DOUBLE PRECISION;
