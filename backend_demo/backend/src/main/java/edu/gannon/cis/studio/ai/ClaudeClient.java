package edu.gannon.cis.studio.ai;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import edu.gannon.cis.studio.common.ApiException;
import edu.gannon.cis.studio.config.ClaudeProperties;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;

/**
 * Calls the Claude API (Messages API) over HTTPS. Only this class talks to Claude,
 * and only the server calls it: the API key never reaches a browser.
 * Every call asks for JSON, and our code checks the JSON before using it.
 */
@Component
public class ClaudeClient {
    public record Reply(JsonNode json, int outputTokens) {}

    private static final Logger log = LoggerFactory.getLogger(ClaudeClient.class);
    /** Rate limited (429), overloaded (529) or a temporary server error: worth retrying a couple of times. */
    private static final Set<Integer> RETRYABLE = Set.of(429, 500, 502, 503, 504, 529);
    private static final int MAX_RETRIES = 2;
    private static final long MAX_WAIT_MS = 10_000; // keeps the whole call well under the dashboard's 60 s timeout

    private final ClaudeProperties props;
    private final ObjectMapper mapper;
    private final RestClient http;

    public ClaudeClient(ClaudeProperties props, ObjectMapper mapper) {
        this.props = props;
        this.mapper = mapper;
        var factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(10_000);
        factory.setReadTimeout(90_000);
        this.http = RestClient.builder().baseUrl("https://api.anthropic.com").requestFactory(factory).build();
    }

    public String model() { return props.model(); }

    public Reply askForJson(String system, String user) {
        if (props.apiKey() == null || props.apiKey().isBlank())
            throw new ApiException(503, "The Claude API key is not set. Set ANTHROPIC_API_KEY and restart the server.");
        Map<String, Object> body = Map.of(
            "model", props.model(),
            "max_tokens", props.maxTokens(),
            "system", system,
            "messages", List.of(Map.of("role", "user", "content", user)));
        // Traffic log for demos: what we send to Claude. The API key is never logged.
        log.info("[Claude API] -> POST /v1/messages model={} chars_sent={}", props.model(), system.length() + user.length());
        log.debug("[Claude API] -> system: {}", system);
        log.debug("[Claude API] -> user: {}", user);
        long startedAt = System.currentTimeMillis();
        JsonNode res;
        for (int attempt = 0; ; attempt++) {
            try {
                res = http.post().uri("/v1/messages")
                    .header("x-api-key", props.apiKey())
                    .header("anthropic-version", "2023-06-01")
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(body)
                    .retrieve()
                    .body(JsonNode.class);
                break;
            } catch (RestClientResponseException e) {
                int status = e.getStatusCode().value();
                boolean busy = status == 429 || status == 529;
                if (!RETRYABLE.contains(status) || attempt == MAX_RETRIES) {
                    if (busy) throw new ApiException(503, "The Claude API is busy right now. Wait a minute and try again.");
                    throw new ApiException(502, "The Claude API answered " + status + ": " + e.getResponseBodyAsString());
                }
                long waitMs = retryDelayMs(e.getResponseHeaders() == null ? null : e.getResponseHeaders().getFirst("retry-after"), attempt);
                log.warn("[Claude API] answered {}, retrying in {} ms (retry {} of {})", status, waitMs, attempt + 1, MAX_RETRIES);
                sleep(waitMs);
            } catch (RestClientException e) {
                throw new ApiException(502, "Could not reach the Claude API: " + e.getMessage());
            }
        }
        StringBuilder text = new StringBuilder();
        for (JsonNode block : res.path("content")) if ("text".equals(block.path("type").asText())) text.append(block.path("text").asText());
        int outTokens = res.path("usage").path("output_tokens").asInt();
        log.info("[Claude API] <- 200 in {} ms, input_tokens={} output_tokens={}",
            System.currentTimeMillis() - startedAt, res.path("usage").path("input_tokens").asInt(), outTokens);
        log.debug("[Claude API] <- reply: {}", text);
        return new Reply(parseJson(text.toString()), outTokens);
    }

    /** Waits as long as the API's retry-after header says (capped), or 1 s, 2 s, ... when there is none. */
    private static long retryDelayMs(String retryAfter, int attempt) {
        long fallback = 1000L << attempt;
        if (retryAfter == null) return fallback;
        try {
            return Math.min(MAX_WAIT_MS, Math.max(0, (long) (Double.parseDouble(retryAfter.trim()) * 1000)));
        } catch (NumberFormatException e) {
            return fallback;
        }
    }

    private static void sleep(long ms) {
        try {
            Thread.sleep(ms);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new ApiException(503, "The request was cancelled while waiting for the Claude API.");
        }
    }

    /** Claude is told to answer with JSON only; this also tolerates ```json fences around it. */
    private JsonNode parseJson(String text) {
        int a = text.indexOf('{'), b = text.lastIndexOf('}');
        if (a < 0 || b <= a) {
            // Usually Claude answered in plain words because the document does not fit the request
            // (for example a biography uploaded as a "Research paper"). Keep the start of its reply in the log.
            log.warn("[Claude API] reply had no JSON object. Start of reply: {}", text.length() > 300 ? text.substring(0, 300) + "..." : text);
            throw new ApiException(422, "Claude could not turn this document into a post. It may not match the content type you picked "
                + "(for example, a biography chosen as a Research paper). Check the file and the type, then try again.");
        }
        try {
            return mapper.readTree(text.substring(a, b + 1));
        } catch (Exception e) {
            throw new ApiException(502, "Claude returned JSON our code could not read. Try again.");
        }
    }
}
