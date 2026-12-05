package net.suevern.vokabel.api;

import net.suevern.vokabel.entity.ListComment;
import net.suevern.vokabel.entity.VocabList;
import net.suevern.vokabel.entity.VocabWord;
import net.suevern.vokabel.repository.ListCommentRepository;
import net.suevern.vokabel.repository.VocabListRepository;
import net.suevern.vokabel.repository.VocabWordRepository;
import net.suevern.vokabel.scan.OcrService;
import net.suevern.vokabel.repository.SchoolClassRepository;
import net.suevern.vokabel.scan.VocabTextParser;
import net.suevern.vokabel.school.LoginSelection;
import net.suevern.vokabel.security.ListAccess;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.oauth2.client.authentication.OAuth2AuthenticationToken;
import org.springframework.security.oauth2.core.user.OAuth2User;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/vocab")
public class VocabApiController {

    private final VocabListRepository vocabListRepository;
    private final VocabWordRepository vocabWordRepository;
    private final ListCommentRepository listCommentRepository;
    private final OcrService ocrService;
    private final SchoolClassRepository schoolClassRepository;

    private static final int MAX_COMMENT_LENGTH = 2000;
    private static final int MAX_WORD_LENGTH = 255;
    private static final int MAX_BULK_WORDS = 500;
    private static final long MAX_SCAN_BYTES = 10L * 1024 * 1024;

    public VocabApiController(VocabListRepository vocabListRepository, VocabWordRepository vocabWordRepository,
                              ListCommentRepository listCommentRepository, OcrService ocrService,
                              SchoolClassRepository schoolClassRepository) {
        this.vocabListRepository = vocabListRepository;
        this.vocabWordRepository = vocabWordRepository;
        this.listCommentRepository = listCommentRepository;
        this.ocrService = ocrService;
        this.schoolClassRepository = schoolClassRepository;
    }

    private ListAccess access(Authentication authentication) {
        return ListAccess.of(authentication, getUserEmail(authentication), LoginSelection.current());
    }

    private String getUserEmail(Authentication authentication) {
        if (authentication == null) {
            return "anonymous@localhost";
        }

        // Handle OAuth2 authentication
        if (authentication instanceof OAuth2AuthenticationToken token) {
            OAuth2User principal = token.getPrincipal();
            if (principal != null) {
                Object email = principal.getAttribute("email");
                return email != null ? email.toString() : "anonymous@localhost";
            }
        }

        // Handle form-based authentication
        if (authentication.getPrincipal() instanceof UserDetails userDetails) {
            return userDetails.getUsername();
        }

        return "anonymous@localhost";
    }

    @GetMapping("/lists")
    public List<VocabList> getLists(Authentication authentication) {
        ListAccess access = access(authentication);
        return vocabListRepository.findAllByOrderByUpdatedAtDesc().stream()
                .filter(access::canView)
                .toList();
    }

    @PostMapping("/lists")
    @PreAuthorize("hasAnyRole('POWERUSER', 'MEMBER')")
    public VocabList createList(@RequestBody Map<String, Object> payload, Authentication authentication) {
        ListAccess access = access(authentication);
        Object nameValue = payload.get("name");
        String name = nameValue instanceof String n && !n.isBlank() ? n : "Neue Liste";
        VocabList list = new VocabList(name, access.email());
        // Admin lists are public as before; Mitnutzer lists start private unless requested otherwise
        Object published = payload.get("published");
        list.setPublished(published instanceof Boolean b ? b : access.admin());
        // New lists belong to the class and subject chosen at sign-in (#50)
        list.setSchoolClass(access.selection().schoolClass());
        list.setSubject(access.selection().subject());
        return vocabListRepository.save(list);
    }

    @GetMapping("/lists/{id}")
    public ResponseEntity<VocabList> getList(@PathVariable Long id, Authentication authentication) {
        ListAccess access = access(authentication);
        return vocabListRepository.findById(id)
                .filter(access::canView)
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.notFound().build());
    }

    @PutMapping("/lists/{id}")
    @PreAuthorize("hasAnyRole('POWERUSER', 'MEMBER')")
    public ResponseEntity<VocabList> updateList(@PathVariable Long id, @RequestBody Map<String, Object> payload, Authentication authentication) {
        ListAccess access = access(authentication);
        return vocabListRepository.findById(id)
                .filter(access::canEdit)
                .map(list -> {
                    if (payload.get("name") instanceof String name && !name.isBlank()) {
                        list.setName(name);
                    }
                    if (payload.get("published") instanceof Boolean published) {
                        list.setPublished(published);
                    }
                    // Class / subject: a valid value, or "" for "all" (admins only)
                    if (payload.get("schoolClass") instanceof String schoolClass) {
                        String value = schoolClass.strip();
                        if (value.isEmpty() ? !access.admin() : !schoolClassRepository.existsByName(value)) {
                            return ResponseEntity.badRequest().<VocabList>build();
                        }
                        list.setSchoolClass(value.isEmpty() ? null : value);
                    }
                    if (payload.get("subject") instanceof String subject) {
                        String value = subject.strip();
                        if (value.isEmpty() ? !access.admin() : !LoginSelection.isSubject(value)) {
                            return ResponseEntity.badRequest().<VocabList>build();
                        }
                        list.setSubject(value.isEmpty() ? null : value);
                    }
                    list.setUpdatedAt(LocalDateTime.now());
                    return ResponseEntity.ok(vocabListRepository.save(list));
                })
                .orElse(ResponseEntity.notFound().build());
    }

    @DeleteMapping("/lists/{id}")
    @PreAuthorize("hasAnyRole('POWERUSER', 'MEMBER')")
    public ResponseEntity<Void> deleteList(@PathVariable Long id, Authentication authentication) {
        ListAccess access = access(authentication);
        return vocabListRepository.findById(id)
                .filter(access::canEdit)
                .map(list -> {
                    vocabListRepository.delete(list);
                    return ResponseEntity.noContent().<Void>build();
                })
                .orElse(ResponseEntity.notFound().build());
    }

    @PostMapping("/lists/{listId}/words")
    @PreAuthorize("hasAnyRole('POWERUSER', 'MEMBER')")
    public ResponseEntity<VocabWord> addWord(@PathVariable Long listId, @RequestBody Map<String, String> payload, Authentication authentication) {
        ListAccess access = access(authentication);
        return vocabListRepository.findById(listId)
                .filter(access::canEdit)
                .map(list -> {
                    VocabWord word = new VocabWord(payload.get("word"), payload.get("translation"));
                    word.setVocabList(list);
                    list.getWords().add(word);
                    list.setUpdatedAt(LocalDateTime.now());
                    vocabListRepository.save(list);
                    return ResponseEntity.ok(word);
                })
                .orElse(ResponseEntity.notFound().build());
    }

    /** Adds several words at once (used after scanning a photo). Entries without word or translation are skipped. */
    @PostMapping("/lists/{listId}/words/bulk")
    @PreAuthorize("hasAnyRole('POWERUSER', 'MEMBER')")
    public ResponseEntity<?> addWords(@PathVariable Long listId, @RequestBody List<Map<String, String>> payload, Authentication authentication) {
        ListAccess access = access(authentication);
        if (payload.size() > MAX_BULK_WORDS) {
            return ResponseEntity.badRequest().body(Map.of("error", "Too many words"));
        }
        return vocabListRepository.findById(listId)
                .filter(access::canEdit)
                .<ResponseEntity<?>>map(list -> {
                    List<VocabWord> added = new ArrayList<>();
                    for (Map<String, String> entry : payload) {
                        String w = entry.get("word") == null ? "" : entry.get("word").strip();
                        String t = entry.get("translation") == null ? "" : entry.get("translation").strip();
                        if (w.isEmpty() || t.isEmpty() || w.length() > MAX_WORD_LENGTH || t.length() > MAX_WORD_LENGTH) {
                            continue;
                        }
                        VocabWord word = new VocabWord(w, t);
                        word.setVocabList(list);
                        list.getWords().add(word);
                        added.add(word);
                    }
                    list.setUpdatedAt(LocalDateTime.now());
                    vocabListRepository.save(list);
                    return ResponseEntity.ok(added);
                })
                .orElse(ResponseEntity.notFound().build());
    }

    /**
     * Reads vocabulary from a photo. Nothing is saved here: the client shows the recognised pairs for
     * correction and then sends them to {@code /lists/{listId}/words/bulk}.
     */
    @PostMapping(value = "/scan", consumes = "multipart/form-data")
    @PreAuthorize("hasAnyRole('POWERUSER', 'MEMBER')")
    public ResponseEntity<?> scan(@RequestParam("image") MultipartFile image,
                                  @RequestParam(value = "lang", defaultValue = "en") String lang) {
        if (image.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Kein Bild hochgeladen."));
        }
        if (image.getSize() > MAX_SCAN_BYTES) {
            return ResponseEntity.badRequest().body(Map.of("error", "Das Bild ist zu groß (max. 10 MB)."));
        }
        if (image.getContentType() == null || !image.getContentType().startsWith("image/")) {
            return ResponseEntity.badRequest().body(Map.of("error", "Bitte ein Foto (JPG oder PNG) hochladen."));
        }
        try {
            String text = ocrService.recognize(image.getBytes(), lang);
            return ResponseEntity.ok(Map.of("text", text, "pairs", VocabTextParser.parse(text)));
        } catch (OcrService.OcrException e) {
            return ResponseEntity.status(422).body(Map.of("error", e.getMessage()));
        } catch (IOException e) {
            return ResponseEntity.badRequest().body(Map.of("error", "Das Bild konnte nicht gelesen werden."));
        }
    }

    @PutMapping("/words/{wordId}")
    @PreAuthorize("hasAnyRole('POWERUSER', 'MEMBER')")
    public ResponseEntity<VocabWord> updateWord(@PathVariable Long wordId, @RequestBody Map<String, Object> payload, Authentication authentication) {
        ListAccess access = access(authentication);
        return vocabWordRepository.findById(wordId)
                .filter(word -> access.canEdit(word.getVocabList()))
                .map(word -> {
                    if (payload.containsKey("word")) word.setWord((String) payload.get("word"));
                    if (payload.containsKey("translation")) word.setTranslation((String) payload.get("translation"));
                    if (payload.containsKey("correct")) word.setCorrect((Integer) payload.get("correct"));
                    if (payload.containsKey("attempts")) word.setAttempts((Integer) payload.get("attempts"));
                    // update alternatives if provided as comma-separated string
                    if (payload.containsKey("alternatives")) {
                        String altStr = (String) payload.get("alternatives");
                        word.getAlternatives().clear();
                        if (altStr != null && !altStr.trim().isEmpty()) {
                            String[] parts = altStr.split(",");
                            for (String p : parts) {
                                String t = p.trim();
                                if (!t.isEmpty()) {
                                    var alt = new net.suevern.vokabel.entity.VocabAlternative(t);
                                    alt.setWord(word);
                                    word.getAlternatives().add(alt);
                                }
                            }
                        }
                    }
                    word.getVocabList().setUpdatedAt(LocalDateTime.now());
                    return ResponseEntity.ok(vocabWordRepository.save(word));
                })
                .orElse(ResponseEntity.notFound().build());
    }

    @DeleteMapping("/words/{wordId}")
    @PreAuthorize("hasAnyRole('POWERUSER', 'MEMBER')")
    public ResponseEntity<Void> deleteWord(@PathVariable Long wordId, Authentication authentication) {
        ListAccess access = access(authentication);
        return vocabWordRepository.findById(wordId)
                .filter(word -> access.canEdit(word.getVocabList()))
                .map(word -> {
                    word.getVocabList().setUpdatedAt(LocalDateTime.now());
                    vocabWordRepository.delete(word);
                    return ResponseEntity.noContent().<Void>build();
                })
                .orElse(ResponseEntity.notFound().build());
    }

    // --- Notes ("Anmerkungen") ---

    /** All notes the current user may see (on own lists, all for admins, plus notes they wrote). */
    @GetMapping("/comments")
    public List<ListComment> getAllComments(Authentication authentication) {
        ListAccess access = access(authentication);
        return listCommentRepository.findAllByOrderByCreatedAtDesc().stream()
                .filter(access::canSeeComment)
                .toList();
    }

    @GetMapping("/lists/{listId}/comments")
    public ResponseEntity<List<ListComment>> getComments(@PathVariable Long listId, Authentication authentication) {
        ListAccess access = access(authentication);
        return vocabListRepository.findById(listId)
                .filter(access::canView)
                .map(list -> ResponseEntity.ok(listCommentRepository.findByVocabListIdOrderByCreatedAtDesc(list.getId()).stream()
                        .filter(access::canSeeComment)
                        .toList()))
                .orElse(ResponseEntity.notFound().build());
    }

    @PostMapping("/lists/{listId}/comments")
    @PreAuthorize("hasAnyRole('POWERUSER', 'MEMBER')")
    public ResponseEntity<?> addComment(@PathVariable Long listId, @RequestBody Map<String, String> payload, Authentication authentication) {
        ListAccess access = access(authentication);
        String text = payload.get("text");
        if (text == null || text.isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Text is required"));
        }
        if (text.length() > MAX_COMMENT_LENGTH) {
            return ResponseEntity.badRequest().body(Map.of("error", "Text is too long"));
        }
        return vocabListRepository.findById(listId)
                .filter(access::canComment)
                .<ResponseEntity<?>>map(list -> ResponseEntity.ok(
                        listCommentRepository.save(new ListComment(list, access.email(), text.trim()))))
                .orElse(ResponseEntity.notFound().build());
    }

    /** Author may change the text; list owner and admins may change the text and mark the note as done. */
    @PutMapping("/comments/{commentId}")
    @PreAuthorize("hasAnyRole('POWERUSER', 'MEMBER')")
    public ResponseEntity<?> updateComment(@PathVariable Long commentId, @RequestBody Map<String, Object> payload, Authentication authentication) {
        ListAccess access = access(authentication);
        return listCommentRepository.findById(commentId)
                .filter(c -> access.isAuthor(c) || access.canManageComment(c))
                .<ResponseEntity<?>>map(comment -> {
                    if (payload.get("text") instanceof String text) {
                        if (text.isBlank() || text.length() > MAX_COMMENT_LENGTH) {
                            return ResponseEntity.badRequest().body(Map.of("error", "Invalid text"));
                        }
                        comment.setText(text.trim());
                    }
                    if (payload.get("done") instanceof Boolean done) {
                        if (!access.canManageComment(comment)) {
                            return ResponseEntity.status(403).body(Map.of("error", "Not allowed"));
                        }
                        comment.setDone(done);
                    }
                    return ResponseEntity.ok(listCommentRepository.save(comment));
                })
                .orElse(ResponseEntity.notFound().build());
    }

    @DeleteMapping("/comments/{commentId}")
    @PreAuthorize("hasAnyRole('POWERUSER', 'MEMBER')")
    public ResponseEntity<Void> deleteComment(@PathVariable Long commentId, Authentication authentication) {
        ListAccess access = access(authentication);
        return listCommentRepository.findById(commentId)
                .filter(c -> access.isAuthor(c) || access.canManageComment(c))
                .map(comment -> {
                    comment.getVocabList().getComments().remove(comment);
                    listCommentRepository.delete(comment);
                    return ResponseEntity.noContent().<Void>build();
                })
                .orElse(ResponseEntity.notFound().build());
    }
}
