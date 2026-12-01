package com.TripToGo.TTGBackend.Services;


import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.util.HexFormat;
import java.util.UUID;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.Pbkdf2PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import com.TripToGo.TTGBackend.DTOs.UserDTOs.UserRegisterDTO;
import com.TripToGo.TTGBackend.Models.User;
import com.TripToGo.TTGBackend.Repositories.UserRepository;

@Service 
public class UserService {
    private static final String HASH_PREFIX = "{pbkdf2}";
    private static final Pbkdf2PasswordEncoder PASSWORDS = Pbkdf2PasswordEncoder.defaultsForSpringSecurity_v5_8();
    private static final SecureRandom RANDOM = new SecureRandom();
    
    private final UserRepository userRepository;
    
    public UserService(
        UserRepository userRepository
    )
    {
        this.userRepository = userRepository;
    }

    // Retrieves a single user and outputs all of their information except for their password
    public User getSingleUser(
        Integer id
    )
    {
        return userRepository.findById(id)
                .orElse(null);
    }

    public Page<User> getAll(Pageable pageable)
    {   
       return userRepository.findAll(pageable);
    }
    
    // Uploads a new user to the database
    // Requires UserRegisterDTO that contains the ff.
    // username, email, password
    @Transactional
    public User createUser(
        UserRegisterDTO newUser
    )
    {
        if (newUser == null || newUser.getUsername() == null || newUser.getEmail() == null
                || newUser.getPassword() == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Username, email, and password are required.");
        }
        String username = newUser.getUsername().strip();
        String email = newUser.getEmail().strip();
        String password = newUser.getPassword();
        validateProfile(username, email);
        validatePassword(password);
        User user = new User();
        user.setUsername(username);
        user.setEmail(email);
        user.setPasswordHash(encodePassword(password));
        return saveProfile(user);
    }

    @Transactional
    public User authenticate(String login, String password) {
        if (login == null || password == null || password.length() > 255) {
            throw invalidLogin();
        }
        String identifier = login.strip();
        User user = (identifier.contains("@") ? userRepository.findByEmail(identifier)
                : userRepository.findByUsername(identifier)).filter(User::isActive).orElseThrow(UserService::invalidLogin);
        if (!matchesPassword(password, user.getPasswordHash())) throw invalidLogin();
        if (!user.getPasswordHash().startsWith(HASH_PREFIX)) {
            // Earlier versions stored passwords directly. Upgrade them after a successful login.
            user.setPasswordHash(encodePassword(password));
        }
        return user;
    }

    private static String encodePassword(String password) {
        return HASH_PREFIX + PASSWORDS.encode(password);
    }

    private static boolean matchesPassword(String password, String stored) {
        return password != null && password.length() <= 255 && (stored.startsWith(HASH_PREFIX)
                ? PASSWORDS.matches(password, stored.substring(HASH_PREFIX.length())) : stored.equals(password));
    }

    private static void validateProfile(String username, String email) {
        if (!username.matches("[A-Za-z0-9_.]{3,50}")) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Use 3 to 50 letters, numbers, dots or underscores for your username.");
        }
        if (email.length() > 100 || !email.matches("[^\\s@\\p{Cntrl}]+@[^\\s@\\p{Cntrl}]+\\.[^\\s@\\p{Cntrl}]+")) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Enter a valid email address.");
        }
    }

    private static void validatePassword(String password) {
        if (password == null || password.length() < 8 || password.length() > 255) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Use 8 to 255 characters for your password.");
        }
    }

    private User saveProfile(User user) {
        try {
            return userRepository.saveAndFlush(user);
        } catch (DataIntegrityViolationException exception) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "That username or email is already taken.");
        }
    }

    private User lockActiveUser(int userId) {
        return userRepository.findForUpdate(userId).filter(User::isActive).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Please log in to continue."));
    }

    private static ResponseStatusException invalidLogin() {
        return new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Incorrect email, username, or password.");
    }

    @Transactional
    public User deleteUser(Integer id) {
        User user = userRepository.findForUpdate(id).orElse(null);
        if (user == null) return null;

        // Hash with a discarded per-deletion random salt so the original data is unique and cannot be reversed.
        user.setEmail(irreversibleHash(user.getEmail(), 100));
        user.setUsername(irreversibleHash(user.getUsername(), 50));
        user.setPasswordHash(encodePassword(UUID.randomUUID().toString()));
        user.setActive(false);

        return userRepository.save(user);
    }

    private static String irreversibleHash(String value, int maxLength) {
        byte[] salt = new byte[32];
        RANDOM.nextBytes(salt);
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            digest.update(salt);
            if (value != null) {
                digest.update(value.getBytes(StandardCharsets.UTF_8));
            }
            String hashed = "del_" + HexFormat.of().formatHex(digest.digest());
            return hashed.length() > maxLength ? hashed.substring(0, maxLength) : hashed;
        } catch (NoSuchAlgorithmException exception) {
            throw new IllegalStateException("SHA-256 algorithm unavailable.", exception);
        }
    }

    @Transactional
    public User updateProfile(int userId, String username, String email) {
        String cleanUsername = username == null ? "" : username.strip();
        String cleanEmail = email == null ? "" : email.strip();
        validateProfile(cleanUsername, cleanEmail);
        User user = lockActiveUser(userId);
        user.setUsername(cleanUsername);
        user.setEmail(cleanEmail);
        return saveProfile(user);
    }

    @Transactional
    public void changePassword(int userId, String currentPassword, String newPassword) {
        validatePassword(newPassword);
        User user = lockActiveUser(userId);
        if (!matchesPassword(currentPassword, user.getPasswordHash())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Your current password is incorrect.");
        }
        user.setPasswordHash(encodePassword(newPassword));
    }
}
