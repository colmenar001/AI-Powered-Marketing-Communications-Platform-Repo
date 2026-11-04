package edu.gannon.cis.studio.auth;

/** A signed-in user. Stored in memory and found by the Bearer token on each request. */
public record Session(long userId, String email, String name, String role) {}
