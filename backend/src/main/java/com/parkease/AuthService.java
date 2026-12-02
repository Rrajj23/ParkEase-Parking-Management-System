package com.parkease;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.PBEKeySpec;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.HexFormat;
import java.util.Map;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

@Service
public class AuthService {
    public record AuthUser(String username, String role, Long workerId, String fullName) {}
    private record LoginSession(AuthUser user, Instant expiresAt) {}

    private static final int ITERATIONS = 120_000;
    private static final int KEY_LENGTH = 256;
    private static final long SESSION_HOURS = 12;
    private final JdbcTemplate db;
    private final Map<String, LoginSession> sessions = new ConcurrentHashMap<>();
    private final SecureRandom random = new SecureRandom();

    public AuthService(JdbcTemplate db) { this.db = db; }

    public Map<String, Object> login(String username, String password) {
        var rows = db.queryForList("SELECT u.username,u.password_salt AS passwordSalt,u.password_hash AS passwordHash,u.role,u.status,u.active,u.worker_id AS workerId,COALESCE(w.full_name,u.full_name,'Administrator') AS fullName FROM app_users u LEFT JOIN workers w ON w.id=u.worker_id WHERE u.username=?", username.trim().toLowerCase());
        if (rows.isEmpty()) throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid username or password");
        var row = rows.get(0);
        String salt = String.valueOf(row.get("passwordSalt"));
        String expected = String.valueOf(row.get("passwordHash"));
        if (!verify(password, salt, expected)) throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid username or password");
        String accountStatus = String.valueOf(row.get("status"));
        if ("PENDING".equals(accountStatus)) throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Your worker registration is awaiting administrator approval");
        Object activeValue = row.get("active");
        boolean isActive = Boolean.TRUE.equals(activeValue) || (activeValue instanceof Number n && n.intValue() == 1);
        if (!"APPROVED".equals(accountStatus) || !isActive) throw new ResponseStatusException(HttpStatus.FORBIDDEN, "This account is not active. Contact an administrator.");
        Long workerId = row.get("workerId") == null ? null : ((Number) row.get("workerId")).longValue();
        AuthUser user = new AuthUser(String.valueOf(row.get("username")), String.valueOf(row.get("role")), workerId, String.valueOf(row.get("fullName")));
        String token = UUID.randomUUID().toString() + UUID.randomUUID().toString().replace("-", "");
        sessions.put(token, new LoginSession(user, Instant.now().plusSeconds(SESSION_HOURS * 3600)));
        return Map.of("token", token, "tokenType", "Bearer", "expiresInSeconds", SESSION_HOURS * 3600, "user", Map.of("username", user.username(), "role", user.role(), "workerId", user.workerId() == null ? 0 : user.workerId(), "fullName", user.fullName()));
    }


    @Transactional
    public Map<String, Object> registerWorker(String fullName, String email, String username, String password) {
        String cleanName = fullName == null ? "" : fullName.trim();
        String cleanEmail = email == null ? "" : email.trim().toLowerCase(Locale.ROOT);
        String cleanUsername = username == null ? "" : username.trim().toLowerCase(Locale.ROOT);
        if (cleanName.length() < 2 || cleanName.length() > 100) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Enter a valid full name");
        if (!cleanEmail.matches("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$")) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Enter a valid email address");
        if (!cleanUsername.matches("^[a-z0-9._-]{3,50}$")) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Username must be 3–50 characters and use letters, numbers, dots, underscores or hyphens");
        if (password == null || password.length() < 8 || password.length() > 100) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Password must be at least 8 characters");
        Integer exists = db.queryForObject("SELECT COUNT(*) FROM app_users WHERE username=? OR email=?", Integer.class, cleanUsername, cleanEmail);
        if (exists != null && exists > 0) throw new ResponseStatusException(HttpStatus.CONFLICT, "Username or email is already registered");
        String workerCode = "PENDING-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase(Locale.ROOT);
        db.update("INSERT INTO workers (worker_code, full_name, active) VALUES (?,?,FALSE)", workerCode, cleanName);
        Long workerId = db.queryForObject("SELECT id FROM workers WHERE worker_code=?", Long.class, workerCode);
        String salt = newSalt();
        db.update("INSERT INTO app_users (username,email,full_name,password_salt,password_hash,role,worker_id,active,status) VALUES (?,?,?,?,?,'WORKER',?,FALSE,'PENDING')",
                cleanUsername, cleanEmail, cleanName, salt, hash(password, salt), workerId);
        return Map.of("message", "Registration submitted. Your account is pending administrator approval.", "status", "PENDING");
    }

    public List<Map<String, Object>> pendingWorkers() {
        return db.queryForList("SELECT u.id AS userId,u.username,u.email,u.full_name AS fullName,u.created_at AS requestedAt,w.id AS workerId,w.worker_code AS workerCode FROM app_users u JOIN workers w ON w.id=u.worker_id WHERE u.role='WORKER' AND u.status='PENDING' ORDER BY u.created_at ASC");
    }

    @Transactional
    public Map<String, Object> approveWorker(long userId) {
        List<Map<String,Object>> rows = db.queryForList("SELECT worker_id FROM app_users WHERE id=? AND role='WORKER' AND status='PENDING'", userId);
        if (rows.isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Pending worker request not found");
        Long workerId = ((Number) rows.get(0).get("worker_id")).longValue();
        db.update("UPDATE workers SET worker_code=CONCAT('W',LPAD(id,3,'0')), active=TRUE WHERE id=?", workerId);
        db.update("UPDATE app_users SET active=TRUE,status='APPROVED' WHERE id=?", userId);
        return Map.of("message", "Worker account approved");
    }

    @Transactional
    public Map<String, Object> rejectWorker(long userId) {
        List<Map<String,Object>> rows = db.queryForList("SELECT worker_id FROM app_users WHERE id=? AND role='WORKER' AND status='PENDING'", userId);
        if (rows.isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Pending worker request not found");
        Long workerId = ((Number) rows.get(0).get("worker_id")).longValue();
        db.update("UPDATE app_users SET active=FALSE,status='REJECTED' WHERE id=?", userId);
        db.update("UPDATE workers SET active=FALSE WHERE id=?", workerId);
        return Map.of("message", "Worker registration rejected");
    }

    @Transactional
    public Map<String, Object> createAdmin(String username, String email, String fullName, String password) {
        String cleanUsername = username.trim().toLowerCase(Locale.ROOT);
        String cleanEmail = email.trim().toLowerCase(Locale.ROOT);
        String cleanName = fullName.trim();
        if (!cleanUsername.matches("^[a-z0-9._-]{3,50}$")) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid username");
        if (!cleanEmail.matches("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$")) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Enter a valid email address");
        if (cleanName.length() < 2 || cleanName.length() > 100) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Enter a valid full name");
        if (password == null || password.length() < 8 || password.length() > 100) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Password must be at least 8 characters");
        Integer exists = db.queryForObject("SELECT COUNT(*) FROM app_users WHERE username=? OR email=?", Integer.class, cleanUsername, cleanEmail);
        if (exists != null && exists > 0) throw new ResponseStatusException(HttpStatus.CONFLICT, "Username or email is already registered");
        String salt = newSalt();
        db.update("INSERT INTO app_users (username,email,full_name,password_salt,password_hash,role,worker_id,active,status) VALUES (?,?,?,?,?,'ADMIN',NULL,TRUE,'APPROVED')",
                cleanUsername, cleanEmail, cleanName, salt, hash(password, salt));
        return Map.of("message", "Administrator account created", "username", cleanUsername);
    }

    private String newSalt() { byte[] bytes = new byte[16]; random.nextBytes(bytes); return HexFormat.of().formatHex(bytes); }
    private String hash(String password, String saltHex) {
        try {
            PBEKeySpec spec = new PBEKeySpec(password.toCharArray(), HexFormat.of().parseHex(saltHex), ITERATIONS, KEY_LENGTH);
            byte[] result = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(spec).getEncoded();
            spec.clearPassword();
            return HexFormat.of().formatHex(result);
        } catch (Exception ex) { throw new IllegalStateException("Unable to secure account password", ex); }
    }

    public AuthUser authenticate(String token) {
        if (token == null || token.isBlank()) return null;
        LoginSession session = sessions.get(token);
        if (session == null) return null;
        if (Instant.now().isAfter(session.expiresAt())) { sessions.remove(token); return null; }
        return session.user();
    }

    public void logout(String token) { if (token != null) sessions.remove(token); }

    private boolean verify(String password, String saltHex, String expectedHex) {
        if (password == null) return false;
        try {
            byte[] salt = HexFormat.of().parseHex(saltHex);
            PBEKeySpec spec = new PBEKeySpec(password.toCharArray(), salt, ITERATIONS, KEY_LENGTH);
            byte[] actual = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(spec).getEncoded();
            spec.clearPassword();
            return MessageDigest.isEqual(actual, HexFormat.of().parseHex(expectedHex));
        } catch (Exception ex) {
            throw new IllegalStateException("Unable to verify account password", ex);
        }
    }
}
