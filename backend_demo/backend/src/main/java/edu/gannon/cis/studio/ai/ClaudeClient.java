package edu.gannon.cis.studio.ai;

import com.anthropic.client.AnthropicClient;
import com.anthropic.client.okhttp.AnthropicOkHttpClient;
import com.anthropic.errors.AnthropicException;
import com.anthropic.errors.AnthropicServiceException;
import com.anthropic.models.messages.ContentBlock;
import com.anthropic.models.messages.Message;
import com.anthropic.models.messages.MessageCreateParams;
import com.anthropic.models.messages.ThinkingConfigDisabled;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import edu.gannon.cis.studio.common.ApiException;
import edu.gannon.cis.studio.config.ClaudeProperties;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

/**
 * Calls the Claude API with the official Anthropic Java SDK. Only this class talks to Claude,
 * and only the server calls it: the API key never reaches a browser.
 * Every call asks for JSON, and our code checks the JSON before using it.
 * The SDK retries rate-limit (429), overloaded (529) and temporary server errors by itself.
 */
@Component
public class ClaudeClient {
    public record Reply(JsonNode json, int outputTokens) {}

    private static final Logger log = LoggerFactory.getLogger(ClaudeClient.class);
    private static final int MAX_RETRIES = 2;
    /** The advisor chatbot uses the cheapest model (about a tenth of the price of Haiku 4.5), with thinking off. */
    private static final String CHAT_MODEL = "claude-haiku-5-5";

    private final ClaudeProperties props;
    private final ObjectMapper mapper;
    private final String baseUrl;
    private volatile AnthropicClient sdk;

    @org.springframework.beans.factory.annotation.Autowired
    public ClaudeClient(ClaudeProperties props, ObjectMapper mapper) {
        this(props, mapper, "");
    }

    /** baseUrl is empty in production (api.anthropic.com); tests point it at a local fake server. */
    public ClaudeClient(ClaudeProperties props, ObjectMapper mapper, String baseUrl) {
        this.props = props;
        this.mapper = mapper;
        this.baseUrl = baseUrl;
    }

    public String model() { return props.model(); }

    public Reply askForJson(String system, String user) {
        Raw raw = send(props.model(), system, List.of(Map.of("role", "user", "content", user)), props.maxTokens(),
            "We couldn't write your post right now. Please try again in a few minutes.");
        return new Reply(parseJson(raw.text()), raw.outputTokens());
    }

    /** A plain-text answer to a conversation. Each message is a map with "role" (user or assistant) and "content". */
    public String chat(String system, List<Map<String, String>> messages, int maxTokens) {
        return send(CHAT_MODEL, system, List.copyOf(messages), maxTokens,
            "The advisor can't answer right now. Please try again in a few minutes.").text().trim();
    }

    /** Built on first use, so the server starts even when no API key is set yet. */
    private AnthropicClient sdk() {
        if (sdk == null) {
            synchronized (this) {
                // The key is sent as the x-api-key header the Messages API expects (the SDK then adds no Bearer header).
                if (sdk == null) {
                    var b = AnthropicOkHttpClient.builder().putHeader("X-Api-Key", props.apiKey()).timeout(Duration.ofSeconds(90)).maxRetries(MAX_RETRIES);
                    if (!baseUrl.isBlank()) b.baseUrl(baseUrl);
                    sdk = b.build();
                }
            }
        }
        return sdk;
    }

    private record Raw(String text, int outputTokens) {}

    private Raw send(String model, String system, List<Map<String, String>> messages, int maxTokens, String unavailable) {
        // People only see the plain message; what actually went wrong goes to the server log.
        if (props.apiKey() == null || props.apiKey().isBlank()) {
            log.error("[Claude API] the API key is not set. Set ANTHROPIC_API_KEY and restart the server.");
            throw new ApiException(503, unavailable);
        }
        MessageCreateParams.Builder params = MessageCreateParams.builder().model(model).maxTokens(maxTokens).system(system);
        // Thinking is billed as output, so the chatbot turns it off.
        if (CHAT_MODEL.equals(model)) params.thinking(ThinkingConfigDisabled.builder().build());
        for (Map<String, String> m : messages) {
            if ("assistant".equals(m.get("role"))) params.addAssistantMessage(m.get("content"));
            else params.addUserMessage(m.get("content"));
        }
        // Traffic log for demos: what we send to Claude. The API key is never logged.
        log.info("[Claude API] -> POST /v1/messages (Anthropic Java SDK) model={} chars_sent={}", model,
            system.length() + messages.stream().mapToInt(m -> m.get("content").length()).sum());
        log.debug("[Claude API] -> system: {}", system);
        log.debug("[Claude API] -> messages: {}", messages);
        long startedAt = System.currentTimeMillis();
        Message res;
        try {
            res = sdk().messages().create(params.build());
        } catch (AnthropicServiceException e) {
            int status = e.statusCode();
            log.error("[Claude API] answered {}: {}", status, e.getMessage());
            throw new ApiException(status == 429 || status == 529 ? 503 : 502, unavailable);
        } catch (AnthropicException e) {
            log.error("[Claude API] could not be reached: {}", e.getMessage());
            throw new ApiException(502, unavailable);
        }
        StringBuilder text = new StringBuilder();
        for (ContentBlock block : res.content()) block.text().ifPresent(t -> text.append(t.text()));
        int outTokens = (int) res.usage().outputTokens();
        log.info("[Claude API] <- 200 in {} ms, input_tokens={} output_tokens={}",
            System.currentTimeMillis() - startedAt, res.usage().inputTokens(), outTokens);
        log.debug("[Claude API] <- reply: {}", text);
        return new Raw(text.toString(), outTokens);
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
