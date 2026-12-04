package net.suevern.vokabel.testdata;

import net.suevern.vokabel.entity.VocabList;
import net.suevern.vokabel.entity.VocabWord;
import net.suevern.vokabel.repository.VocabListRepository;
import net.suevern.vokabel.security.CustomUserDetailsService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Inserts a published list with ten test vocabularies on startup, but only if enabled
 * ({@code testdata.enabled=true}, e.g. in the Forge preview) and the database has no lists yet.
 */
@Component
@ConditionalOnProperty(name = "testdata.enabled", havingValue = "true")
public class TestDataSeeder implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(TestDataSeeder.class);

    public static final String LIST_NAME = "Testvokabeln Englisch";

    static final String[][] WORDS = {
            {"apple", "Apfel"},
            {"house", "Haus"},
            {"dog", "Hund"},
            {"cat", "Katze"},
            {"book", "Buch"},
            {"school", "Schule"},
            {"friend", "Freund"},
            {"water", "Wasser"},
            {"tree", "Baum"},
            {"car", "Auto"},
    };

    private final VocabListRepository vocabListRepository;
    private final String ownerEmail;

    public TestDataSeeder(VocabListRepository vocabListRepository,
                          @Value("${testdata.owner:" + CustomUserDetailsService.BOOTSTRAP_USERNAME + "}") String ownerEmail) {
        this.vocabListRepository = vocabListRepository;
        this.ownerEmail = ownerEmail;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        seed();
    }

    /** Creates the test list unless lists already exist. Returns true if something was inserted. */
    public boolean seed() {
        if (vocabListRepository.count() > 0) {
            log.info("Test data skipped: database already contains vocabulary lists");
            return false;
        }
        VocabList list = new VocabList(LIST_NAME, ownerEmail);
        list.setPublished(true);
        for (String[] pair : WORDS) {
            VocabWord word = new VocabWord(pair[0], pair[1]);
            word.setVocabList(list);
            list.getWords().add(word);
        }
        vocabListRepository.save(list);
        log.info("Test data inserted: list '{}' with {} words (owner {})", LIST_NAME, WORDS.length, ownerEmail);
        return true;
    }
}
