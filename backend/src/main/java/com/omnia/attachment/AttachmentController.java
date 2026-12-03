package com.omnia.attachment;

import com.omnia.common.CurrentUser;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

/** 메모 파일 동기화: 기기가 메모에 쓰인 파일 id 를 보내 없는 것만 올리고, 기기에 없는 것은 받아 간다 */
@RestController
@RequestMapping("/api/attachments")
public class AttachmentController {

    private final AttachmentService service;

    public AttachmentController(AttachmentService service) {
        this.service = service;
    }

    @PostMapping("/missing")
    public List<UUID> missing(@RequestBody List<UUID> ids) {
        return service.missing(CurrentUser.ID, ids);
    }

    @PutMapping(path = "/{id}", consumes = MediaType.APPLICATION_OCTET_STREAM_VALUE)
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void save(@PathVariable UUID id, @RequestBody(required = false) byte[] data) {
        service.save(CurrentUser.ID, id, data == null ? new byte[0] : data); // 빈 파일도 그대로
    }

    @GetMapping("/{id}")
    public ResponseEntity<byte[]> get(@PathVariable UUID id) {
        return ResponseEntity.ok()
                .contentType(MediaType.APPLICATION_OCTET_STREAM)
                // 올린 파일이 웹 페이지로 열리지 않게
                .header("Content-Disposition", "attachment")
                .header("X-Content-Type-Options", "nosniff")
                .cacheControl(CacheControl.noStore())
                .body(service.get(CurrentUser.ID, id));
    }
}
