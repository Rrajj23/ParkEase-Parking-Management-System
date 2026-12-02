package com.parkease;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.HandlerInterceptor;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@Component
public class AuthInterceptor implements HandlerInterceptor {
    private final AuthService auth;
    private static final Pattern WORKER_SHIFT = Pattern.compile("^/api/workers/(\\d+)/shift(?:/(?:start|end))?$");
    public AuthInterceptor(AuthService auth) { this.auth = auth; }

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) throws Exception {
        String path = request.getRequestURI();
        if (path.length() > 1 && path.endsWith("/")) path = path.substring(0, path.length() - 1);
        if ("OPTIONS".equalsIgnoreCase(request.getMethod()) || "/api/auth/login".equals(path) || "/api/auth/register".equals(path)) return true;
        String header = request.getHeader("Authorization");
        String token = header != null && header.startsWith("Bearer ") ? header.substring(7) : null;
        AuthService.AuthUser user = auth.authenticate(token);
        if (user == null) { response.sendError(HttpStatus.UNAUTHORIZED.value(), "Please log in"); return false; }
        request.setAttribute("authUser", user);

        boolean adminOnly = path.startsWith("/api/auth/admin/") || path.equals("/api/workers") || path.equals("/api/history") || path.equals("/api/dashboard") || path.startsWith("/api/admin/");
        boolean workerOnly = path.startsWith("/api/worker/") || path.startsWith("/api/vehicles/") || path.startsWith("/api/tickets/") || path.matches("^/api/workers/\\d+/shift(?:/(?:start|end))?$");
        if (adminOnly && !"ADMIN".equals(user.role())) { response.sendError(HttpStatus.FORBIDDEN.value(), "Admin access required"); return false; }
        if (workerOnly && !"WORKER".equals(user.role())) { response.sendError(HttpStatus.FORBIDDEN.value(), "Worker access required"); return false; }
        Matcher matcher = WORKER_SHIFT.matcher(path);
        if (matcher.matches() && user.workerId() != Long.parseLong(matcher.group(1))) { response.sendError(HttpStatus.FORBIDDEN.value(), "You can only access your own shift"); return false; }
        return true;
    }
}
