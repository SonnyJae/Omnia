-- 동기화 조회(userId + updatedAt > since) 용 인덱스
CREATE INDEX idx_todo_user_updated ON todo (user_id, updated_at);
CREATE INDEX idx_schedule_user_updated ON schedule (user_id, updated_at);
CREATE INDEX idx_assignment_user_updated ON assignment (user_id, updated_at);
CREATE INDEX idx_note_user_updated ON note (user_id, updated_at);
