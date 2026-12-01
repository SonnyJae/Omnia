package com.omnia.common;

import java.util.UUID;

/**
 * 로그인 기능 전까지 사용하는 임시 사용자.
 * 인증을 붙이면 SecurityContext에서 꺼내도록 이 부분만 교체하면 된다.
 */
public final class CurrentUser {

    public static final UUID ID = UUID.fromString("00000000-0000-0000-0000-000000000001");

    private CurrentUser() {
    }
}
