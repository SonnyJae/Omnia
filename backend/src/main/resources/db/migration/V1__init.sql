-- 초기 스키마 (Flyway 도입 시점에 Hibernate 가 만들던 스키마와 동일)
-- 이후 변경은 V2__..., V3__... 처럼 새 파일로 추가한다. 이미 적용된 파일은 절대 수정하지 않는다.

CREATE TABLE todo (
    id          UUID                        NOT NULL PRIMARY KEY,
    user_id     UUID                        NOT NULL,
    created_at  TIMESTAMP(6) WITH TIME ZONE NOT NULL,
    updated_at  TIMESTAMP(6) WITH TIME ZONE NOT NULL,
    edited_at   TIMESTAMP(6) WITH TIME ZONE,
    deleted     BOOLEAN                     NOT NULL,
    title       VARCHAR(200)                NOT NULL,
    done        BOOLEAN                     NOT NULL,
    due_date    DATE,
    priority    VARCHAR(10)                 NOT NULL CHECK (priority IN ('LOW', 'MEDIUM', 'HIGH')),
    memo        TEXT
);

CREATE TABLE schedule (
    id          UUID                        NOT NULL PRIMARY KEY,
    user_id     UUID                        NOT NULL,
    created_at  TIMESTAMP(6) WITH TIME ZONE NOT NULL,
    updated_at  TIMESTAMP(6) WITH TIME ZONE NOT NULL,
    edited_at   TIMESTAMP(6) WITH TIME ZONE,
    deleted     BOOLEAN                     NOT NULL,
    title       VARCHAR(200)                NOT NULL,
    all_day     BOOLEAN                     NOT NULL,
    start_at    TIMESTAMP(6)                NOT NULL,
    end_at      TIMESTAMP(6)                NOT NULL,
    location    VARCHAR(200),
    memo        TEXT
);
CREATE INDEX idx_schedule_user_start ON schedule (user_id, start_at);

CREATE TABLE assignment (
    id            UUID                        NOT NULL PRIMARY KEY,
    user_id       UUID                        NOT NULL,
    created_at    TIMESTAMP(6) WITH TIME ZONE NOT NULL,
    updated_at    TIMESTAMP(6) WITH TIME ZONE NOT NULL,
    edited_at     TIMESTAMP(6) WITH TIME ZONE,
    deleted       BOOLEAN                     NOT NULL,
    title         VARCHAR(200)                NOT NULL,
    requester     VARCHAR(100)                NOT NULL,
    assigned_date DATE                        NOT NULL,
    due_date      DATE,
    due_time      TIME(0),
    status        VARCHAR(20)                 NOT NULL CHECK (status IN ('RECEIVED', 'IN_PROGRESS', 'ON_HOLD', 'DONE')),
    priority      VARCHAR(10)                 NOT NULL CHECK (priority IN ('LOW', 'MEDIUM', 'HIGH')),
    instructions  TEXT,
    result        TEXT,
    checklist     TEXT
);

CREATE TABLE note (
    id          UUID                        NOT NULL PRIMARY KEY,
    user_id     UUID                        NOT NULL,
    created_at  TIMESTAMP(6) WITH TIME ZONE NOT NULL,
    updated_at  TIMESTAMP(6) WITH TIME ZONE NOT NULL,
    edited_at   TIMESTAMP(6) WITH TIME ZONE,
    deleted     BOOLEAN                     NOT NULL,
    title       VARCHAR(200),
    content     TEXT,
    pinned      BOOLEAN                     NOT NULL,
    tags        TEXT
);
