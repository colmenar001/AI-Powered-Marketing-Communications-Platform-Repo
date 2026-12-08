package edu.gannon.cis.studio.document;

/**
 * Checks that a file's first bytes match its extension, so "virus.exe" renamed to "paper.pdf" is rejected.
 * This is NOT a malware scan (no antivirus engine runs); it only stops obviously mislabeled files.
 */
public final class FileSignature {
    private FileSignature() {}

    public static boolean matches(String ext, byte[] b) {
        return switch (ext) {
            case "pdf" -> startsWith(b, '%', 'P', 'D', 'F', '-');
            case "docx", "pptx" -> startsWith(b, 'P', 'K', 3, 4);
            case "doc" -> startsWith(b, 0xD0, 0xCF, 0x11, 0xE0);
            case "png" -> startsWith(b, 0x89, 'P', 'N', 'G');
            case "jpg", "jpeg" -> startsWith(b, 0xFF, 0xD8, 0xFF);
            case "txt" -> isText(b);
            default -> false;
        };
    }

    private static boolean startsWith(byte[] b, int... sig) {
        // PDF readers allow a few junk bytes before %PDF, but we stay strict.
        if (b.length < sig.length) return false;
        for (int i = 0; i < sig.length; i++) if ((b[i] & 0xFF) != sig[i]) return false;
        return true;
    }

    private static boolean isText(byte[] b) {
        if (startsWith(b, 0xFF, 0xFE) || startsWith(b, 0xFE, 0xFF)) return true;   // UTF-16 text (Windows "Unicode") has NUL bytes
        int n = Math.min(b.length, 4096);
        for (int i = 0; i < n; i++) if (b[i] == 0) return false;   // NUL bytes mean binary
        return true;
    }
}
