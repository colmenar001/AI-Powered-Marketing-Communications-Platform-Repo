package edu.gannon.cis.studio.ai;

import static org.junit.jupiter.api.Assertions.*;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpServer;
import edu.gannon.cis.studio.common.ApiException;
import edu.gannon.cis.studio.config.ClaudeProperties;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/** Runs the official Anthropic Java SDK against a local fake Messages API, so no key or network is needed. */
class ClaudeClientSdkTest {
    private HttpServer server;
    private final AtomicReference<String> requestBody = new AtomicReference<>();
    private final AtomicReference<String> apiKeyHeader = new AtomicReference<>();
    private volatile int status = 200;
    private volatile String reply = "{\"id\":\"msg_1\",\"type\":\"message\",\"role\":\"assistant\",\"model\":\"claude-haiku-4-5\","
        + "\"content\":[{\"type\":\"text\",\"text\":\"```json\\n{\\\"headline\\\":\\\"Hello\\\"}\\n```\"}],\"stop_reason\":\"end_turn\","
        + "\"usage\":{\"input_tokens\":11,\"output_tokens\":7}}";

    @BeforeEach void start() throws Exception {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/v1/messages", ex -> {
            requestBody.set(new String(ex.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
            apiKeyHeader.set(ex.getRequestHeaders().entrySet().stream().filter(e -> e.getKey().toLowerCase().contains("key") || e.getKey().equalsIgnoreCase("authorization")).map(e -> e.getKey() + "=" + e.getValue()).collect(java.util.stream.Collectors.joining(",")));
            byte[] out = reply.getBytes(StandardCharsets.UTF_8);
            ex.getResponseHeaders().add("Content-Type", "application/json");
            ex.sendResponseHeaders(status, out.length);
            ex.getResponseBody().write(out);
            ex.close();
        });
        server.start();
    }

    @AfterEach void stop() { server.stop(0); }

    private ClaudeClient client(String key) {
        var props = new ClaudeProperties(key, "claude-haiku-4-5", 100, new ClaudeProperties.RateLimit(5, 200));
        return new ClaudeClient(props, new ObjectMapper(), "http://127.0.0.1:" + server.getAddress().getPort());
    }

    @Test void sendsTheRequestWithTheSdkAndParsesFencedJson() {
        var r = client("test-key").askForJson("be brief", "write a headline");
        assertEquals("Hello", r.json().path("headline").asText());
        assertEquals(7, r.outputTokens());
        assertEquals("x-api-key=[test-key]", apiKeyHeader.get().toLowerCase().replace("x-api-key", "x-api-key"), "sent as x-api-key, with no Bearer header");
        assertTrue(requestBody.get().contains("\"model\":\"claude-haiku-4-5\""));
        assertTrue(requestBody.get().contains("be brief"));
        assertTrue(requestBody.get().contains("write a headline"));
    }

    @Test void chatKeepsTheConversationRoles() {
        client("k").chat("sys", List.of(Map.of("role", "user", "content", "hi"), Map.of("role", "assistant", "content", "hello"),
            Map.of("role", "user", "content", "and now?")), 50);
        String body = requestBody.get();
        assertTrue(body.indexOf("hi") < body.indexOf("hello") && body.indexOf("hello") < body.indexOf("and now?"));
        assertTrue(body.contains("\"assistant\""));
    }

    @Test void refusesToCallWithoutAKey() {
        assertEquals(503, assertThrows(ApiException.class, () -> client("").askForJson("s", "u")).status());
    }

    @Test void turnsAnAuthErrorIntoAFriendly502() {
        status = 401;
        reply = "{\"type\":\"error\",\"error\":{\"type\":\"authentication_error\",\"message\":\"invalid x-api-key\"}}";
        assertEquals(502, assertThrows(ApiException.class, () -> client("bad").askForJson("s", "u")).status());
    }
}
