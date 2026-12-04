package edu.gannon.cis.studio.maintenance;

import edu.gannon.cis.studio.config.StudioProperties;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Component;

/** Writes clear warnings at start-up for settings that are fine for a demo but unsafe for real use. It never stops the server. */
@Component
public class StartupChecks implements ApplicationRunner {
    private static final Logger log = LoggerFactory.getLogger(StartupChecks.class);

    private final StudioProperties props;
    private final String address, claudeKey;

    public StartupChecks(StudioProperties props, @Value("${server.address:127.0.0.1}") String address, @Value("${claude.api-key:}") String claudeKey) {
        this.props = props; this.address = address; this.claudeKey = claudeKey;
    }

    @Override public void run(ApplicationArguments args) { warnings().forEach(log::warn); }

    /** The warnings that apply right now (empty when the settings look safe). Kept separate so it can be tested. */
    List<String> warnings() {
        java.util.ArrayList<String> w = new java.util.ArrayList<>();
        boolean demoPasswords = props.users() != null && props.users().stream().anyMatch(u -> u.password() != null && u.password().startsWith("ChangeMe-"));
        boolean exposed = !(address.equals("127.0.0.1") || address.equals("localhost") || address.equals("::1"));
        if (demoPasswords && exposed) w.add("SECURITY: the server listens on " + address + " and still uses the demo passwords (ChangeMe-...). Set FACULTY_PASSWORD, APPROVER_PASSWORD and the admin password before anyone else can reach it.");
        else if (demoPasswords) w.add("Note: the demo passwords (ChangeMe-...) are in use. That is fine on this computer; change them before sharing the server.");
        if (props.corsOrigins() != null && props.corsOrigins().stream().anyMatch(o -> o.equals("*"))) w.add("SECURITY: CORS allows every origin (*). List only the dashboard and news site addresses.");
        if (claudeKey == null || claudeKey.isBlank()) w.add("The Claude API key is not set (ANTHROPIC_API_KEY), so AI steps will fail until it is.");
        return w;
    }
}
