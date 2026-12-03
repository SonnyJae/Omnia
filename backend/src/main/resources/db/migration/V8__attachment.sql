-- 메모에 넣은 파일의 원본. 메모 글에는 이름과 'photo:<id>' 만 적혀 있고, 파일은 한 번 올리면 바뀌지 않는다
CREATE TABLE attachment (
    id          UUID                        NOT NULL PRIMARY KEY,
    user_id     UUID                        NOT NULL,
    created_at  TIMESTAMP(6) WITH TIME ZONE NOT NULL,
    data        BYTEA                       NOT NULL
);
CREATE INDEX idx_attachment_user ON attachment (user_id);
