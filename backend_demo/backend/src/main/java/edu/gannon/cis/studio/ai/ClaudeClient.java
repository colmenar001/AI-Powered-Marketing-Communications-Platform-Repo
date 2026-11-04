package edu.gannon.cis.studio.ai;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import edu.gannon.cis.studio.common.ApiException;
import edu.gannon.cis.studio.config.ClaudeProperties;
import java.util.List;
import java.util.Map;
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
        JsonNode res;
        try {
            res = http.post().uri("/v1/messages")
                .header("x-api-key", props.apiKey())
                .header("anthropic-version", "2023-06-01")
                .contentType(MediaType.APPLICATION_JSON)
                .body(body)
                .retrieve()
                .body(JsonNode.class);
        } catch (RestClientResponseException e) {
            throw new ApiException(502, "The Claude API answered " + e.getStatusCode().value() + ": " + e.getResponseBodyAsString());
        } catch (RestClientException e) {
            throw new ApiException(502, "Could not reach the Claude API: " + e.getMessage());
        }
        StringBuilder text = new StringBuilder();
        for (JsonNode block : res.path("content")) if ("text".equals(block.path("type").asText())) text.append(block.path("text").asText());
        return new Reply(parseJson(text.toString()), res.path("usage").path("output_tokens").asInt());
    }

    /** Claude is told to answer with JSON only; this also tolerates ```json fences around it. */
    private JsonNode parseJson(String text) {
        int a = text.indexOf('{'), b = text.lastIndexOf('}');
        if (a < 0 || b <= a) throw new ApiException(502, "Claude did not return JSON. Try again.");
        try {
            return mapper.readTree(text.substring(a, b + 1));
        } catch (Exception e) {
            throw new ApiException(502, "Claude returned JSON our code could not read. Try again.");
        }
    }
}
