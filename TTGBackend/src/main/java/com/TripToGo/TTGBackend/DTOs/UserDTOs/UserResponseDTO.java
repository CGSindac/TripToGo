
package com.TripToGo.TTGBackend.DTOs.UserDTOs;

import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Getter
@Setter
@NoArgsConstructor
public class UserResponseDTO extends UserDTO {
    private Integer userID;
    private boolean admin;

    public UserResponseDTO(Integer userID, String username, String email, boolean admin) {
        super(username, email);
        this.userID = userID;
        this.admin = admin;
    }
}
