package com.omnia.sync;

import com.omnia.common.CurrentUser;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/sync")
public class SyncController {

    private final SyncService service;

    public SyncController(SyncService service) {
        this.service = service;
    }

    /** 기기 변경분을 보내고, 서버 변경분을 받는다 (한 번의 요청으로 push + pull) */
    @PostMapping
    public SyncDto.Response sync(@Valid @RequestBody SyncDto.Request req) {
        return service.sync(CurrentUser.ID, req);
    }
}
