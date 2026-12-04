package com.TripToGo.TTGBackend.DTOs.UserDTOs;

import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Getter
@Setter
@NoArgsConstructor
public class UserRegisterDTO extends UserDTO {
    private String password;

    public UserRegisterDTO(String username, String password, String email) {
        super(username, email);
        this.password = password;
    }
}