package com.TripToGo.TTGBackend.Services;

import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import com.TripToGo.TTGBackend.DTOs.UserDTOs.UserRegisterDTO;
import com.TripToGo.TTGBackend.Models.User;
import com.TripToGo.TTGBackend.Repositories.ReviewRepo.ReviewAccountRepository;

@Service
public class AuthService {
    private static final Duration SESSION_DURATION = Duration.ofHours(12);

    private record Session(int userId, Instant expiresAt) {}
    public record SignIn(String token, User user) {}

    private final Map<String, Session> sessions = new ConcurrentHashMap<>();
    private final UserService users;
    private final ReviewAccountRepository accounts;

    public AuthService(UserService users, ReviewAccountRepository accounts) {
        this.users = users;
        this.accounts = accounts;
    }

    public SignIn login(String login, String password) {
        return startSession(users.authenticate(login, password));
    }

    public SignIn register(UserRegisterDTO request) {
        return startSession(users.createUser(request));
    }

    private SignIn startSession(User user) {
        Instant now = Instant.now();
        sessions.values().removeIf(session -> !session.expiresAt().isAfter(now));
        String token = UUID.randomUUID().toString();
        sessions.put(token, new Session(user.getUserId(), now.plus(SESSION_DURATION)));
        return new SignIn(token, user);
    }

    public User requireUser(String authorization) {
        User user = users.getSingleUser(requireSessionUserId(authorization));
        if (user == null || !user.isActive()) throw unauthorized();
        return user;
    }

    public void requireAdmin(User user) {
        if (!isAdmin(user)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Administrator access is required.");
        }
    }

    public boolean isAdmin(User user) {
        return accounts.findAdmin(user.getUserId()).isPresent();
    }

    public void logout(String authorization) {
        String token = bearerToken(authorization);
        if (token != null) sessions.remove(token);
    }

    public int requireSessionUserId(String authorization) {
        String token = bearerToken(authorization);
        Session session = token == null ? null : sessions.get(token);
        if (session == null || !session.expiresAt().isAfter(Instant.now())) throw unauthorized();
        return session.userId();
    }

    private static ResponseStatusException unauthorized() {
        return new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Please log in to continue.");
    }

    private static String bearerToken(String authorization) {
        return authorization != null && authorization.startsWith("Bearer ") ? authorization.substring(7) : null;
    }
}
