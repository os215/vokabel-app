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
}
