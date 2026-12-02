-- 완료 시각 (주간 리뷰 '이번 주 한 일'). 완료가 아니면 null. 기능 이전에 완료된 항목도 null
ALTER TABLE todo ADD COLUMN completed_at TIMESTAMP(6) WITH TIME ZONE;
ALTER TABLE assignment ADD COLUMN completed_at TIMESTAMP(6) WITH TIME ZONE;
