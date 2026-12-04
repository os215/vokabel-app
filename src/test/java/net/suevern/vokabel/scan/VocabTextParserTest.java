package net.suevern.vokabel.scan;

import net.suevern.vokabel.scan.VocabTextParser.Pair;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

class VocabTextParserTest {

    @Test
    void splitsCommonSeparators() {
        String text = """
                apple - Apfel
                house = Haus
                dog: Hund
                cat; Katze
                tree | Baum
                bird\tVogel
                to look after – sich kümmern um
                """;
        assertEquals(List.of(
                new Pair("apple", "Apfel"),
                new Pair("house", "Haus"),
                new Pair("dog", "Hund"),
                new Pair("cat", "Katze"),
                new Pair("tree", "Baum"),
                new Pair("bird", "Vogel"),
                new Pair("to look after", "sich kümmern um")
        ), VocabTextParser.parse(text));
    }

    @Test
    void splitsTwoColumnsSeparatedByWideGap() {
        String text = "the weather      das Wetter\nto go out    ausgehen\n";
        assertEquals(List.of(
                new Pair("the weather", "das Wetter"),
                new Pair("to go out", "ausgehen")
        ), VocabTextParser.parse(text));
    }

    @Test
    void keepsHyphenatedWordsTogether() {
        assertEquals(List.of(new Pair("well-known", "bekannt")),
                VocabTextParser.parse("well-known - bekannt"));
    }

    @Test
    void stripsNumberingBulletsAndNoise() {
        String text = """
                1. apple - Apfel
                12) pear - Birne
                • plum - Pflaume
                | "cherry" - Kirsche |
                """;
        assertEquals(List.of(
                new Pair("apple", "Apfel"),
                new Pair("pear", "Birne"),
                new Pair("plum", "Pflaume"),
                new Pair("cherry", "Kirsche")
        ), VocabTextParser.parse(text));
    }

    @Test
    void skipsEmptyAndNonTextLines() {
        String text = "\n   \n---\n42\n||| ___\napple - Apfel\n\n";
        assertEquals(List.of(new Pair("apple", "Apfel")), VocabTextParser.parse(text));
    }

    @Test
    void keepsLinesWithoutSeparatorForManualCompletion() {
        assertEquals(List.of(new Pair("Unit 3 Vocabulary", "")),
                VocabTextParser.parse("Unit 3 Vocabulary"));
    }

    @Test
    void handlesNullAndLimitsLength() {
        assertTrue(VocabTextParser.parse(null).isEmpty());
        String longWord = "a".repeat(400);
        Pair pair = VocabTextParser.parse(longWord + " - lang").getFirst();
        assertEquals(VocabTextParser.MAX_LENGTH, pair.word().length());
        assertEquals("lang", pair.translation());
    }

    @Test
    void tesseractLanguagesAlwaysIncludeGermanAndFallBackToEnglish() {
        assertEquals("fra+deu", OcrService.tesseractLanguages("fr"));
        assertEquals("lat+deu", OcrService.tesseractLanguages("la"));
        assertEquals("eng+deu", OcrService.tesseractLanguages("xx; rm -rf /"));
        assertEquals("eng+deu", OcrService.tesseractLanguages(null));
    }

    @Test
    void dropsPhoneticTranscriptionInColumns() {
        // Real Tesseract output for a textbook-style page: word, [transcription], translation
        String text = """
                apple                [’zepl]                  Apfel

                the weather       [de 'wede]             das Wetter
                thought             [9>:t]                   Gedanke
                to go out           /,gau ‘avt/             ausgehen
                bridge               [brid3]                  Brücke
                """;
        assertEquals(List.of(
                new Pair("apple", "Apfel"),
                new Pair("the weather", "das Wetter"),
                new Pair("thought", "Gedanke"),
                new Pair("to go out", "ausgehen"),
                new Pair("bridge", "Brücke")
        ), VocabTextParser.parse(text));
    }

    @Test
    void phoneticTranscriptionSeparatesCompactLines() {
        String text = """
                apple ['zepl] Apfel
                church [tf3:tf] Kirche
                to go out /,gau 'avt/ ausgehen
                house |haus] Haus
                """;
        assertEquals(List.of(
                new Pair("apple", "Apfel"),
                new Pair("church", "Kirche"),
                new Pair("to go out", "ausgehen"),
                new Pair("house", "Haus")
        ), VocabTextParser.parse(text));
    }

    @Test
    void dropsTranscriptionWrittenInIpaCharacters() {
        assertEquals(List.of(new Pair("thought", "Gedanke")), VocabTextParser.parse("thought θɔːt Gedanke"));
        assertEquals(List.of(new Pair("apple", "Apfel")), VocabTextParser.parse("apple [ˈæpl] - Apfel"));
    }

    @Test
    void keepsSlashesInsideWordsAndFrenchLigatures() {
        assertEquals(List.of(new Pair("he/she/it", "er/sie/es")), VocabTextParser.parse("he/she/it - er/sie/es"));
        assertEquals(List.of(new Pair("un œuf", "ein Ei")), VocabTextParser.parse("un œuf - ein Ei"));
    }

    @Test
    void keepsWordWhenOnlyTranscriptionFollows() {
        assertEquals(List.of(new Pair("apple", "")), VocabTextParser.parse("apple [ˈæpl]"));
    }
}
