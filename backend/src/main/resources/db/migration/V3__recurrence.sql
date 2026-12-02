-- 반복 규칙 (RecurrenceConverter 형식: "freq=WEEKLY;interval=1;days=1,3;until=2027-01-31;except=2026-12-10;anchor=2026-12-01")
-- null = 반복 없음
ALTER TABLE todo ADD COLUMN recurrence TEXT;
ALTER TABLE schedule ADD COLUMN recurrence TEXT;
