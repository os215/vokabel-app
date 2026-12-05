package net.suevern.vokabel.school;

import net.suevern.vokabel.entity.SchoolClass;
import net.suevern.vokabel.repository.SchoolClassRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

/**
 * Inserts the initial classes when there are none, so the login page always offers at least one.
 * Admins add and delete classes at {@code /users}; the last class cannot be deleted.
 */
@Component
public class SchoolClassSeeder implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(SchoolClassSeeder.class);

    public static final List<String> DEFAULT_CLASSES = List.of("7Gb 26/27", "7R 26/27");

    private final SchoolClassRepository schoolClassRepository;

    public SchoolClassSeeder(SchoolClassRepository schoolClassRepository) {
        this.schoolClassRepository = schoolClassRepository;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        seed();
    }

    public boolean seed() {
        if (schoolClassRepository.count() > 0) {
            return false;
        }
        DEFAULT_CLASSES.forEach(name -> schoolClassRepository.save(new SchoolClass(name)));
        log.info("Inserted default classes {}", DEFAULT_CLASSES);
        return true;
    }
}
