-- 메모에 넣은 사진. 메모 글에는 'photo:<id>' 로만 적혀 있고, 사진은 한 번 올리면 바뀌지 않는다
CREATE TABLE photo (
    id          UUID                        NOT NULL PRIMARY KEY,
    user_id     UUID                        NOT NULL,
    created_at  TIMESTAMP(6) WITH TIME ZONE NOT NULL,
    data        BYTEA                       NOT NULL
);
CREATE INDEX idx_photo_user ON photo (user_id);
