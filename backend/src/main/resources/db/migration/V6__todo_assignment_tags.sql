-- 할 일·업무 태그 (프로젝트 등으로 묶기). TagsConverter 형식: 줄바꿈 구분
ALTER TABLE todo ADD COLUMN tags TEXT;
ALTER TABLE assignment ADD COLUMN tags TEXT;
