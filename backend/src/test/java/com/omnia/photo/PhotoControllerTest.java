package com.omnia.photo;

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
class PhotoControllerTest {

    private static final byte[] JPEG = {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, 1, 2, 3};

    @Autowired
    MockMvc mvc;
    @Autowired
    PhotoRepository photos;
    @Autowired
    NoteRepository notes;
    @Autowired
    TransactionTemplate tx;

    @AfterEach
    void clean() {
        photos.deleteAll();
        notes.deleteAll();
    }

    private void upload(UUID id, byte[] data, int status) throws Exception {
        mvc.perform(put("/api/photos/" + id).contentType(MediaType.IMAGE_JPEG).content(data)).andExpect(status().is(status));
    }

    @Test
    void uploadOnceThenDownload() throws Exception {
        UUID id = UUID.randomUUID();
        UUID other = UUID.randomUUID();
        upload(id, JPEG, 204);
        upload(id, JPEG, 204); // 다시 올려도 그대로

        mvc.perform(post("/api/photos/missing").contentType(MediaType.APPLICATION_JSON)
                        .content("[\"" + id + "\",\"" + other + "\"]"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0]").value(other.toString()));
        mvc.perform(get("/api/photos/" + id)).andExpect(status().isOk())
                .andExpect(content().contentType(MediaType.IMAGE_JPEG)).andExpect(content().bytes(JPEG));
        mvc.perform(get("/api/photos/" + other)).andExpect(status().isNotFound());
    }

    @Test
    void rejectsNonJpeg() throws Exception {
        upload(UUID.randomUUID(), "<html>".getBytes(), 400);
    }

    @Test
    void deletesOnlyPhotosNoNoteUses() throws Exception {
        UUID used = UUID.randomUUID();
        UUID unused = UUID.randomUUID();
        upload(used, JPEG, 204);
        upload(unused, JPEG, 204);
        Note note = new Note(UUID.randomUUID(), CurrentUser.ID);
        note.update(null, "사진\n\n![사진](photo:" + used + ")", false, List.of());
        notes.save(note);

        tx.executeWithoutResult(s -> assertEquals(0, photos.deleteUnused(Instant.now().minusSeconds(3600)))); // 방금 올린 것은 남긴다
        tx.executeWithoutResult(s -> assertEquals(1, photos.deleteUnused(Instant.now().plusSeconds(1))));
        assertEquals(List.of(used), photos.findExistingIds(CurrentUser.ID, List.of(used, unused)));
    }
}
