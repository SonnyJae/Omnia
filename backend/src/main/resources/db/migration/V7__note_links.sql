-- 메모 ↔ 업무·일정 연결. 한 줄에 하나 'assignments:<uuid>' / 'schedules:<uuid>' (TagsConverter 형식)
ALTER TABLE note ADD COLUMN links TEXT;
