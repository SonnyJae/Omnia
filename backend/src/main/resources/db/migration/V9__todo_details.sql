-- 할 일 자세히: 마감 시각·진행 상태·처리 결과·체크리스트 (업무와 같은 형식)
ALTER TABLE todo ADD COLUMN due_time TIME;
ALTER TABLE todo ADD COLUMN status VARCHAR(20);
ALTER TABLE todo ADD COLUMN result TEXT;
ALTER TABLE todo ADD COLUMN checklist TEXT;
