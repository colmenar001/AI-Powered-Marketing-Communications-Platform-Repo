package edu.gannon.cis.studio.common;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * Records each step the server runs, which technology ran it, and how long it really took.
 * The dashboard shows this list in the System Trace panel, and every step is also logged
 * with a tag like [PDFBox] or [Claude] so the console tells the same story.
 */
public class Trace {
    private static final Logger log = LoggerFactory.getLogger("trace");
    private final List<Map<String, Object>> steps = new ArrayList<>();
    private long mark = System.nanoTime();

    /** Start timing the next step. */
    public void start() { mark = System.nanoTime(); }

    /** Finish a step: its time is measured from the last start() or step(). */
    public void step(String step, String tech, String detail) {
        long ms = (System.nanoTime() - mark) / 1_000_000;
        Map<String, Object> s = new LinkedHashMap<>();
        s.put("step", step);
        s.put("tech", tech);
        s.put("ms", ms);
        s.put("detail", detail);
        steps.add(s);
        log.info("[{}] {} ({} ms): {}", tech, step, ms, detail);
        mark = System.nanoTime();
    }

    public List<Map<String, Object>> steps() { return steps; }
}
