package edu.gannon.cis.studio.template;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Small helpers for the template engine, which works on plain maps and lists (the shape Jackson reads JSON into).
 * Keeping the engine free of Spring and Jackson types means it can be unit tested, and run from a command line,
 * without a database or a web server.
 */
final class J {
    private J() {}

    @SuppressWarnings("unchecked")
    static Map<String, Object> map(Object o) { return o instanceof Map<?, ?> m ? (Map<String, Object>) m : new LinkedHashMap<>(); }

    @SuppressWarnings("unchecked")
    static List<Object> list(Object o) { return o instanceof List<?> l ? (List<Object>) l : new ArrayList<>(); }

    static Map<String, Object> map(Map<String, Object> m, String k) { return map(m.get(k)); }
    static List<Object> list(Map<String, Object> m, String k) { return list(m.get(k)); }

    static String str(Object o) { return o == null ? null : String.valueOf(o); }
    static String str(Map<String, Object> m, String k) { return str(m.get(k)); }
    static String str(Map<String, Object> m, String k, String dflt) { Object v = m.get(k); return v == null ? dflt : String.valueOf(v); }

    static double num(Object o, double dflt) {
        if (o instanceof Number n) return n.doubleValue();
        if (o instanceof String s) { try { return Double.parseDouble(s); } catch (NumberFormatException e) { return dflt; } }
        return dflt;
    }
    static double num(Map<String, Object> m, String k, double dflt) { return num(m.get(k), dflt); }
    static int integer(Map<String, Object> m, String k, int dflt) { return (int) Math.round(num(m.get(k), dflt)); }

    static boolean bool(Map<String, Object> m, String k) { return Boolean.TRUE.equals(m.get(k)); }

    /** True when the value is a whole number (JSON 3 or 3.0, not 3.5). Grid boxes must be whole grid units. */
    static boolean whole(Object o) { return o instanceof Number n && n.doubleValue() == Math.rint(n.doubleValue()); }

    /** A deep copy of maps and lists, so a resolved design never shares objects with the layout it came from. */
    @SuppressWarnings("unchecked")
    static <T> T copy(T o) {
        if (o instanceof Map<?, ?> m) {
            Map<String, Object> out = new LinkedHashMap<>();
            m.forEach((k, v) -> out.put(String.valueOf(k), copy(v)));
            return (T) out;
        }
        if (o instanceof List<?> l) {
            List<Object> out = new ArrayList<>();
            for (Object v : l) out.add(copy(v));
            return (T) out;
        }
        return o;
    }

    static Map<String, Object> of(Object... kv) {
        Map<String, Object> m = new LinkedHashMap<>();
        for (int i = 0; i + 1 < kv.length; i += 2) m.put(String.valueOf(kv[i]), kv[i + 1]);
        return m;
    }

    static boolean lockedOn(Map<String, Object> el, String what) { return bool(map(el, "locks"), what); }
}
