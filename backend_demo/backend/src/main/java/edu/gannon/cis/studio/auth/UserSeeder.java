package edu.gannon.cis.studio.auth;

import dev.samstevens.totp.secret.DefaultSecretGenerator;
import edu.gannon.cis.studio.config.StudioProperties;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.CommandLineRunner;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

/**
 * Creates the demo accounts on first start and prints each one's 2FA setup key.
 * Add the key to an authenticator app (Google Authenticator, Microsoft Authenticator, 1Password)
 * by choosing "enter a setup key", or paste the otpauth link into a QR code generator.
 */
@Component
public class UserSeeder implements CommandLineRunner {
    private static final Logger log = LoggerFactory.getLogger(UserSeeder.class);
    private final JdbcTemplate db;
    private final PasswordEncoder encoder;
    private final StudioProperties props;

    public UserSeeder(JdbcTemplate db, PasswordEncoder encoder, StudioProperties props) {
        this.db = db; this.encoder = encoder; this.props = props;
    }

    @Override
    public void run(String... args) {
        for (var u : props.users()) {
            Integer n = db.queryForObject("SELECT count(*) FROM app_user WHERE email = ?", Integer.class, u.email());
            String secret;
            if (n == 0) {
                secret = new DefaultSecretGenerator().generate();
                // department is a code such as CIS; users without one belong to CIS (department 1)
                db.update("INSERT INTO app_user (email, name, role, password_hash, totp_secret, department_id) VALUES (?, ?, ?, ?, ?, " +
                        "coalesce((SELECT id FROM department WHERE code = ?), 1))",
                        u.email(), u.name(), u.role(), encoder.encode(u.password()), secret, u.department());
                log.info("[Seed] Created {} ({})", u.email(), u.role());
            } else {
                secret = db.queryForObject("SELECT totp_secret FROM app_user WHERE email = ?", String.class, u.email());
            }
            String label = URLEncoder.encode("CIS Content Studio:" + u.email(), StandardCharsets.UTF_8);
            log.info("[2FA] {} setup key: {}   otpauth://totp/{}?secret={}&issuer=CIS%20Content%20Studio",
                    u.email(), secret, label, secret);
        }
    }
}
