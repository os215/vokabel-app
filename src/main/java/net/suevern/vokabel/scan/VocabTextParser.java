package net.suevern.vokabel.scan;

import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Turns recognised text (one vocabulary entry per line) into word/translation pairs.
 * Typical layouts: "apple - Apfel", "apple = Apfel", "apple: Apfel", "apple; Apfel" or two columns
 * separated by a wide gap ("apple      Apfel"). Lines without a separator are kept with an empty
 * translation so the user can complete them in the preview.
 */
public final class VocabTextParser {

    public record Pair(String word, String translation) {}

    static final int MAX_LENGTH = 255;

    /** Separators in order of preference. The first one that splits a line into two non-empty parts wins. */
    private static final List<Pattern> SEPARATORS = List.of(
            Pattern.compile("\t+"),
            Pattern.compile("\\s+[-–—]+\\s+"),
            Pattern.compile("\\s*[=≈→]+\\s*"),
            Pattern.compile("\\s*\\|\\s*"),
            Pattern.compile("\\s*;\\s*"),
            Pattern.compile("\\s*:\\s+"),
            Pattern.compile("\\s{2,}")
    );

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
