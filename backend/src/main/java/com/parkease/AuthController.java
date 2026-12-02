package com.parkease;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.web.bind.annotation.*;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/auth")
public class AuthController {
    private final AuthService auth;
    public AuthController(AuthService auth) { this.auth = auth; }

    public record LoginRequest(@NotBlank String username, @NotBlank String password) {}
    public record WorkerRegistrationRequest(@NotBlank @Size(min=2,max=100) String fullName,
                                            @NotBlank @Email String email,
                                            @NotBlank @Size(min=3,max=50) String username,
                                            @NotBlank @Size(min=8,max=100) String password) {}
    public record AdminCreateRequest(@NotBlank @Size(min=2,max=100) String fullName,
                                     @NotBlank @Email String email,
                                     @NotBlank @Size(min=3,max=50) String username,
                                     @NotBlank @Size(min=8,max=100) String password) {}

    @PostMapping("/login")
    public Map<String, Object> login(@Valid @RequestBody LoginRequest body) {
        return auth.login(body.username(), body.password());
    }

    @PostMapping("/register")
    public Map<String, Object> register(@Valid @RequestBody WorkerRegistrationRequest body) {
        return auth.registerWorker(body.fullName(), body.email(), body.username(), body.password());
    }

    @GetMapping("/admin/pending-workers")
    public List<Map<String,Object>> pendingWorkers() { return auth.pendingWorkers(); }

    @PostMapping("/admin/workers/{userId}/approve")
    public Map<String,Object> approveWorker(@PathVariable long userId) { return auth.approveWorker(userId); }

    @PostMapping("/admin/workers/{userId}/reject")
    public Map<String,Object> rejectWorker(@PathVariable long userId) { return auth.rejectWorker(userId); }

    @PostMapping("/admin/accounts")
    public Map<String,Object> createAdmin(@Valid @RequestBody AdminCreateRequest body) {
        return auth.createAdmin(body.username(), body.email(), body.fullName(), body.password());
    }

    @PostMapping("/logout")
    public Map<String, Object> logout(HttpServletRequest request) {
        String header = request.getHeader("Authorization");
        if (header != null && header.startsWith("Bearer ")) auth.logout(header.substring(7));
        return Map.of("message", "Logged out");
    }
}
