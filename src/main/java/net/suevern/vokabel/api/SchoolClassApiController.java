package net.suevern.vokabel.api;

import net.suevern.vokabel.entity.SchoolClass;
import net.suevern.vokabel.repository.SchoolClassRepository;
import net.suevern.vokabel.school.LoginSelection;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

/** Classes ("Klassen") users pick at sign-in. Everybody may read them, only admins add or delete. */
@RestController
@RequestMapping("/api/classes")
public class SchoolClassApiController {

    static final int MAX_NAME_LENGTH = 50;

    private final SchoolClassRepository schoolClassRepository;

    public SchoolClassApiController(SchoolClassRepository schoolClassRepository) {
        this.schoolClassRepository = schoolClassRepository;
    }

    @GetMapping
    public List<SchoolClass> getClasses() {
        return schoolClassRepository.findAllByOrderByNameAsc();
    }

    /** The class and subject chosen at sign-in, plus the subjects to choose from. */
    @GetMapping("/selection")
    public Map<String, Object> getSelection() {
        LoginSelection selection = LoginSelection.current();
        Map<String, Object> result = new HashMap<>();
        result.put("schoolClass", selection.schoolClass());
        result.put("subject", selection.subject());
        result.put("subjects", LoginSelection.SUBJECTS);
        return result;
    }

    @PostMapping
    @PreAuthorize("hasRole('POWERUSER')")
    public ResponseEntity<?> addClass(@RequestBody Map<String, String> payload) {
        String name = payload.get("name") == null ? "" : payload.get("name").strip().replaceAll("\\s+", " ");
        if (name.isEmpty() || name.length() > MAX_NAME_LENGTH) {
            return ResponseEntity.badRequest().body(Map.of("error", "Bitte einen Klassennamen mit höchstens " + MAX_NAME_LENGTH + " Zeichen angeben."));
        }
        if (schoolClassRepository.existsByName(name)) {
            return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("error", "Die Klasse „" + name + "“ gibt es schon."));
        }
        return ResponseEntity.ok(schoolClassRepository.save(new SchoolClass(name)));
    }

    /**
     * Deletes a class. Lists keep their class name, so they are only visible to admins afterwards
     * (nobody can sign in with that class any more). The last class cannot be deleted, or nobody could sign in.
     */
    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('POWERUSER')")
    public ResponseEntity<?> deleteClass(@PathVariable Long id) {
        if (!schoolClassRepository.existsById(id)) {
            return ResponseEntity.notFound().build();
        }
        if (schoolClassRepository.count() <= 1) {
            return ResponseEntity.badRequest().body(Map.of("error", "Die letzte Klasse kann nicht gelöscht werden – sonst kann sich niemand mehr anmelden."));
        }
        schoolClassRepository.deleteById(id);
        return ResponseEntity.noContent().build();
    }
}
