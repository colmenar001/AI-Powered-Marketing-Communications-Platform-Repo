package edu.gannon.cis.studio.config;

import java.util.List;
import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "studio")
public record StudioProperties(String uploadDir, List<String> corsOrigins, List<SeedUser> users) {
    public record SeedUser(String email, String name, String role, String password, String department) {}
}
