package net.suevern.vokabel.scan;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Map;
import java.util.concurrent.Semaphore;
import java.util.concurrent.TimeUnit;

/**
 * Reads text from a photo with the Tesseract command line tool (installed in the runtime image).
 */
@Service
public class OcrService {

    /** Foreign languages offered in the UI → Tesseract language codes. German is always added. */
    public static final Map<String, String> LANGUAGES = Map.of(
            "en", "eng",
            "fr", "fra",
            "es", "spa",
            "it", "ita",
            "la", "lat"
    );

    private final String command;
    private final long timeoutSeconds;
    /** Tesseract is CPU/memory heavy – only run a couple of scans at the same time. */
    private final Semaphore slots = new Semaphore(2);

    public OcrService(@Value("${scan.tesseract-command:tesseract}") String command,
                      @Value("${scan.timeout-seconds:60}") long timeoutSeconds) {
        this.command = command;
        this.timeoutSeconds = timeoutSeconds;
    }

    public static class OcrException extends Exception {
        public OcrException(String message) {
            super(message);
        }
    }

    static String tesseractLanguages(String language) {
        String foreign = LANGUAGES.getOrDefault(language == null ? "" : language, "eng");
        return foreign + "+deu";
    }

    public String recognize(byte[] image, String language) throws OcrException {
        Path file = null;
        Path output = null;
        try {
            if (!slots.tryAcquire(timeoutSeconds, TimeUnit.SECONDS)) {
                throw new OcrException("Die Texterkennung ist gerade ausgelastet. Bitte gleich nochmal versuchen.");
            }
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new OcrException("Abgebrochen");
        }
        try {
            file = Files.createTempFile("vocab-scan-", ".img");
            Files.write(file, image);
            output = Files.createTempFile("vocab-scan-", ".txt");
            ProcessBuilder pb = new ProcessBuilder(List.of(command, file.toString(), "stdout",
                    "-l", tesseractLanguages(language), "--psm", "6",
                    "-c", "preserve_interword_spaces=1"));
            pb.redirectOutput(output.toFile());
            pb.redirectError(ProcessBuilder.Redirect.DISCARD);
            pb.environment().put("OMP_THREAD_LIMIT", "1");
            Process process = pb.start();
            process.getOutputStream().close();
            if (!process.waitFor(timeoutSeconds, TimeUnit.SECONDS)) {
                process.destroyForcibly();
                throw new OcrException("Die Texterkennung hat zu lange gedauert.");
            }
            if (process.exitValue() != 0) {
                throw new OcrException("Das Bild konnte nicht gelesen werden.");
            }
            return Files.readString(output, StandardCharsets.UTF_8);
        } catch (IOException e) {
            throw new OcrException("Die Texterkennung ist nicht verfügbar.");
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new OcrException("Abgebrochen");
        } finally {
            slots.release();
            deleteQuietly(file);
            deleteQuietly(output);
        }
    }

    private static void deleteQuietly(Path path) {
        if (path == null) return;
        try {
            Files.deleteIfExists(path);
        } catch (IOException ignored) {
            // temp file cleanup is best effort
        }
    }
}
