package com.TripToGo.TTGBackend.Components;

import org.springframework.stereotype.Component;

import com.TripToGo.TTGBackend.DTOs.UserDTOs.UserResponseDTO;
import com.TripToGo.TTGBackend.Models.User;
import com.TripToGo.TTGBackend.Services.AuthService;

@Component
public class UserResponseMapper implements ResponseMapper<User, UserResponseDTO>{
    private final AuthService auth;

    public UserResponseMapper(AuthService auth) {
        this.auth = auth;
    }
    
    @Override 
    public UserResponseDTO toDTO(User user)
    {
        return new UserResponseDTO(
            user.getUserId(),
            user.getUsername(),
            user.getEmail(),
            auth.isAdmin(user)
        );
    }
}
