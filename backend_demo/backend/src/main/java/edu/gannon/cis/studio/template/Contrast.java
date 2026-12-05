package edu.gannon.cis.studio.template;

/** WCAG 2.x contrast maths. The same formulas live in the dashboard's lib-template.js so the editor previews the server's verdict. */
public final class Contrast {
    private Contrast() {}

    /** "#97002E" -> {0.592, 0, 0.180} (0..1). Throws IllegalArgumentException for anything that is not #RRGGBB. */
    public static double[] rgb(String hex) {
        if (hex == null || !hex.matches("#[0-9a-fA-F]{6}")) throw new IllegalArgumentException("Colors must look like #97002E.");
        int v = Integer.parseInt(hex.substring(1), 16);
        return new double[] {((v >> 16) & 255) / 255.0, ((v >> 8) & 255) / 255.0, (v & 255) / 255.0};
    }

    public static double luminance(double[] c) {
        double[] l = new double[3];
        for (int i = 0; i < 3; i++) l[i] = c[i] <= 0.03928 ? c[i] / 12.92 : Math.pow((c[i] + 0.055) / 1.055, 2.4);
        return 0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2];
    }

    public static double ratio(double[] a, double[] b) {
        double la = luminance(a), lb = luminance(b);
        return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
    }

    public static double ratio(String a, String b) { return ratio(rgb(a), rgb(b)); }

    /** top drawn over bottom at the given opacity. */
    public static double[] blend(double[] top, double[] bottom, double alpha) {
        return new double[] {top[0] * alpha + bottom[0] * (1 - alpha), top[1] * alpha + bottom[1] * (1 - alpha), top[2] * alpha + bottom[2] * (1 - alpha)};
    }

    /** WCAG AA: 4.5:1 for body text, 3:1 for large text (48 px and up on these canvases, about 24 pt at 2x). */
    public static double required(double px) { return px >= 48 ? 3.0 : 4.5; }
}
