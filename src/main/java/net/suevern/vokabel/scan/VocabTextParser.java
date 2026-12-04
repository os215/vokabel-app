package net.suevern.vokabel.scan;

import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Turns recognised text (one vocabulary entry per line) into word/translation pairs.
 * Typical layouts: "apple - Apfel", "apple = Apfel", "apple: Apfel", "apple; Apfel" or two columns
 * separated by a wide gap ("apple      Apfel"). Phonetic transcriptions as printed in textbooks
 * ("apple [ˈæpl] Apfel", "to go out /ˌɡəʊ ˈaʊt/ ausgehen") are dropped; their position serves as the
 * column separator. Lines without a separator are kept with an empty translation so the user can
 * complete them in the preview.
 */
public final class VocabTextParser {

    public record Pair(String word, String translation) {}

    static final int MAX_LENGTH = 255;

    /** Separators in order of preference. The first one that splits a line into two non-empty parts wins. */
    private static final List<Pattern> SEPARATORS = List.of(
            Pattern.compile("\\s*\t[\\s\t]*"),
            Pattern.compile("\\s+[-–—]+\\s+"),
            Pattern.compile("\\s*[=≈→]+\\s*"),
            Pattern.compile("\\s*\\|\\s*"),
            Pattern.compile("\\s*;\\s*"),
            Pattern.compile("\\s*:\\s+"),
            Pattern.compile("\\s{2,}")
    );

    /**
     * Phonetic transcription: anything in square/curly brackets (OCR sometimes misreads one of the brackets
     * as "|", "(" or ")"), or between slashes that stand apart from the words ("he/she" is kept).
     */
    private static final Pattern PHONETIC = Pattern.compile(
            "[\\[{][^\\[\\]{}\\n]{0,60}[\\]}|)]"
            + "|[|(][^\\[\\]{}|()\\n]{0,60}[\\]}]"
            + "|(?<=^|\\s)/[^/\\n]{1,60}/(?=\\s|$)");
    /** Words written in IPA characters (in case the transcription is recognised without brackets). */
    private static final Pattern IPA_WORD = Pattern.compile(
            "\\S*[ˈˌːəæɑɒɔʌɜɪʊʃʒθðŋɛɡɐʁɲʎʔ]\\S*");

    private static final Pattern SEPARATOR_NEXT_TO_TAB = Pattern.compile(
            "\\s*[-–—=≈→:;|]*\\s*\t[\\s\t]*[-–—=≈→:;|]*\\s*");

    /** Leading numbering or bullets like "1.", "12)", "•", "-", "*". */
    private static final Pattern LEADING_MARK = Pattern.compile("^(?:\\d{1,3}[.)]\\s*|[•·*▪►-]\\s+)");
    /** Leftover OCR noise at the edges (quotes, pipes, underscores, …). */
    private static final Pattern EDGE_NOISE = Pattern.compile("^[\\s|_~`'\"„“”‚‘’»«]+|[\\s|_~`'\"„“”‚‘’»«,]+$");
    private static final Pattern HAS_LETTER = Pattern.compile("\\p{L}");

    private VocabTextParser() {}

    public static List<Pair> parse(String text) {
        List<Pair> pairs = new ArrayList<>();
        if (text == null) return pairs;
        for (String rawLine : text.split("\\R")) {
            String line = rawLine.replace(' ', ' ').strip();
            line = LEADING_MARK.matcher(line).replaceFirst("");
            line = removePhonetics(line);
            if (!HAS_LETTER.matcher(line).find()) continue;

            Pair pair = split(line);
            String word = clean(pair.word());
            String translation = clean(pair.translation());
            if (!HAS_LETTER.matcher(word).find()) {
                if (!HAS_LETTER.matcher(translation).find()) continue;
                word = translation;
                translation = "";
            }
            pairs.add(new Pair(limit(word), limit(translation)));
        }
        return pairs;
    }

    /** Replaces phonetic transcriptions with a tab, so they act as the separator between word and translation. */
    static String removePhonetics(String line) {
        String result = PHONETIC.matcher(line).replaceAll("\t");
        result = IPA_WORD.matcher(result).replaceAll("\t");
        // "apple [ˈæpl] - Apfel": a separator next to the transcription belongs to it
        return SEPARATOR_NEXT_TO_TAB.matcher(result).replaceAll("\t");
    }

    private static Pair split(String line) {
        for (Pattern separator : SEPARATORS) {
            Matcher m = separator.matcher(line);
            while (m.find()) {
                String left = line.substring(0, m.start()).strip();
                String right = line.substring(m.end()).strip();
                if (!left.isEmpty() && !right.isEmpty()) {
                    return new Pair(left, right);
                }
            }
        }
        return new Pair(line, "");
    }

    private static String clean(String s) {
        String result = EDGE_NOISE.matcher(s).replaceAll("");
        return result.replaceAll("\\s+", " ").strip();
    }

    private static String limit(String s) {
        return s.length() > MAX_LENGTH ? s.substring(0, MAX_LENGTH) : s;
    }
}
