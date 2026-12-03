package com.omnia.attachment;

import com.omnia.common.CurrentUser;
import com.omnia.note.Note;
import com.omnia.note.NoteRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
class AttachmentControllerTest {

    private static final byte[] DATA = {0, (byte) 0xFF, 13, 10, 1, 2, 3};

    @Autowired
    MockMvc mvc;
    @Autowired
    AttachmentRepository attachments;
    @Autowired
    NoteRepository notes;
    @Autowired
    TransactionTemplate tx;

    @AfterEach
    void clean() {
        attachments.deleteAll();
        notes.deleteAll();
    }

    private void upload(UUID id, byte[] data, int status) throws Exception {
        mvc.perform(put("/api/attachments/" + id).contentType(MediaType.APPLICATION_OCTET_STREAM).content(data)).andExpect(status().is(status));
    }

    @Test
    void uploadOnceThenDownload() throws Exception {
        UUID id = UUID.randomUUID();
        UUID other = UUID.randomUUID();
        upload(id, DATA, 204);
        upload(id, DATA, 204); // 다시 올려도 그대로

        mvc.perform(post("/api/attachments/missing").contentType(MediaType.APPLICATION_JSON)
                        .content("[\"" + id + "\",\"" + other + "\"]"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0]").value(other.toString()));
        mvc.perform(get("/api/attachments/" + id)).andExpect(status().isOk())
                .andExpect(content().contentType(MediaType.APPLICATION_OCTET_STREAM)).andExpect(content().bytes(DATA));
        mvc.perform(get("/api/attachments/" + other)).andExpect(status().isNotFound());
    }

    @Test
    void acceptsEmptyFileAndRejectsTooLarge() throws Exception {
        UUID empty = UUID.randomUUID();
        upload(empty, new byte[0], 204);
        mvc.perform(get("/api/attachments/" + empty)).andExpect(status().isOk()).andExpect(content().bytes(new byte[0]));
        upload(UUID.randomUUID(), new byte[AttachmentService.MAX_BYTES + 1], 400);
    }

    @Test
    void deletesOnlyAttachmentsNoNoteUses() throws Exception {
        UUID used = UUID.randomUUID();
        UUID unused = UUID.randomUUID();
        upload(used, DATA, 204);
        upload(unused, DATA, 204);
        Note note = new Note(UUID.randomUUID(), CurrentUser.ID);
        note.update(null, "사진\n\n![사진](photo:" + used + ")", false, List.of());
        notes.save(note);

        tx.executeWithoutResult(s -> assertEquals(0, attachments.deleteUnused(Instant.now().minusSeconds(3600)))); // 방금 올린 것은 남긴다
        tx.executeWithoutResult(s -> assertEquals(1, attachments.deleteUnused(Instant.now().plusSeconds(1))));
        assertEquals(List.of(used), attachments.findExistingIds(CurrentUser.ID, List.of(used, unused)));
    }
}
