package com.TripToGo.TTGBackend.Controllers;

import org.springframework.http.ProblemDetail;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import com.TripToGo.TTGBackend.Components.UserResponseMapper;
import com.TripToGo.TTGBackend.DTOs.UserDTOs.UserRegisterDTO;
import com.TripToGo.TTGBackend.DTOs.UserDTOs.UserResponseDTO;
import com.TripToGo.TTGBackend.Services.AuthService;
import com.TripToGo.TTGBackend.Services.AuthService.SignIn;
import com.TripToGo.TTGBackend.Services.UserService;

@RestController 
@CrossOrigin
@RequestMapping ("/auth")
public class AuthController {
    public record LoginRequest(String login, String password) {}
    public record LoginResponse(String token, UserResponseDTO account) {}
    public record ChangePasswordRequest(String currentPassword, String newPassword) {}

    private final AuthService auth;
    private final UserService users;
    private final UserResponseMapper mapper;

    public AuthController(AuthService auth, UserService users, UserResponseMapper mapper) {
        this.auth = auth;
        this.users = users;
        this.mapper = mapper;
    }

    @GetMapping("/health")
    public String healthCheck()
    {
        return "Users Endpoint healthy";
    }

    @PostMapping("/login")
    public LoginResponse login(@RequestBody LoginRequest request) {
        return loginResponse(auth.login(request.login(), request.password()));
    }

    @PostMapping("/register")
    public LoginResponse register(@RequestBody UserRegisterDTO request) {
        return loginResponse(auth.register(request));
    }

    @PostMapping("/logout")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void logout(@RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorization) {
        auth.logout(authorization);
    }

    @PutMapping("/change-password")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void changePassword(@RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorization,
            @RequestBody ChangePasswordRequest request) {
        users.changePassword(auth.requireSessionUserId(authorization), request.currentPassword(), request.newPassword());
    }

    private LoginResponse loginResponse(SignIn signIn) {
        return new LoginResponse(signIn.token(), mapper.toDTO(signIn.user()));
    }

    @ExceptionHandler(ResponseStatusException.class)
    public ProblemDetail handleAuthError(ResponseStatusException exception) {
        return exception.getBody();
    }
}   
