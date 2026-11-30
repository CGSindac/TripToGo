package com.TripToGo.TTGBackend.Controllers;

import com.TripToGo.TTGBackend.Components.UserResponseMapper;
import com.TripToGo.TTGBackend.DTOs.UserDTOs.UserResponseDTO;
import com.TripToGo.TTGBackend.DTOs.UserDTOs.UserRegisterDTO;
import com.TripToGo.TTGBackend.Models.User;
import com.TripToGo.TTGBackend.Services.AuthService;
import com.TripToGo.TTGBackend.Services.UserService;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController 
@RequestMapping ("/users")
@CrossOrigin 
public class Usercontroller {
    public record UpdateProfileRequest(String username, String email) {}

    private final UserService userService;
    private final AuthService auth;
    private final UserResponseMapper mapper;

    public Usercontroller(UserService userService, AuthService auth, UserResponseMapper mapper) {
        this.userService = userService;
        this.auth = auth;
        this.mapper = mapper;
    }

    @GetMapping("/me")
    public ResponseEntity<UserResponseDTO> getAccount(
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorization) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(mapper.toDTO(auth.requireUser(authorization)));
    }

    @PutMapping("/me")
    public UserResponseDTO updateAccount(
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorization,
            @RequestBody UpdateProfileRequest request) {
        int userId = auth.requireSessionUserId(authorization);
        return mapper.toDTO(userService.updateProfile(userId, request.username(), request.email()));
    }

    // Health Check For /users Path
    @GetMapping("/health")
    public String healthCheck()
    {
        return "Auth Endpoint healthy";
    }

    // Get List of Users
    // May take query parametrs of the ff.
    // 'page' - current page
    // 'size' - next s papers from 'page'
    // 'sortBy' - configures the sort parameter, can be the ff. ['username', 'user_id', ]
    @GetMapping ("/all")
    public Page<User> getUsers(
        @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorization,
        @RequestParam (defaultValue = "0") int page,
        @RequestParam (defaultValue = "5" ) int limit,
        @RequestParam (defaultValue = "username") String sortBy, 
        @RequestParam (defaultValue = "true") boolean asc
    )
    {   
        auth.requireAdmin(auth.requireUser(authorization));
        Sort sort = asc ? Sort.by(sortBy).ascending() : Sort.by(sortBy).descending();
        Pageable pageable = PageRequest.of(page, limit, sort);
        return userService.getAll(pageable);
    }

    // Get a user
    @GetMapping ("")
    public User getUser(
        @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorization,
        @RequestParam Integer id
    )
    {
        User caller = auth.requireUser(authorization);
        if (!caller.getUserId().equals(id)) auth.requireAdmin(caller);
        return userService.getSingleUser(id);
    }

    // Create new user
    @PostMapping ("/new")
    public User newUser(
        @RequestBody UserRegisterDTO request
    )
    {
        return userService.createUser(request);
    }

    // Deletes a user
    // requires a query parameter 'id' representing a user's id
    @DeleteMapping ("/delete")
    public User deleteUser(
        @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorization,
        @RequestParam Integer id
    )
    {
        auth.requireAdmin(auth.requireUser(authorization));
        return userService.deleteUser(id);
    }


    @ExceptionHandler(ResponseStatusException.class)
    public ProblemDetail handleAccountError(ResponseStatusException exception) {
        return exception.getBody();
    }
}
