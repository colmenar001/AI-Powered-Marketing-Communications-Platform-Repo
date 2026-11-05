package edu.gannon.cis.studio.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "claude")
public record ClaudeProperties(String apiKey, String model, int maxTokens, RateLimit rateLimit) {
    /** How many Claude calls are allowed: per user per minute, and for the whole server per day. */
    public record RateLimit(int perUserPerMinute, int perDay) {}
}
