package com.transitpulse.dto;

import com.transitpulse.model.Role;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public class AuthDtos {

    public record RegisterRequest(
            @NotBlank @Size(min = 2, max = 80) String fullName,
            @NotBlank @Email String email,
            @NotBlank @Size(min = 6, max = 80) String password,
            @NotNull Role role,
            @Size(max = 20) String phone
    ) {}

    public record LoginRequest(
            @NotBlank @Email String email,
            @NotBlank String password
    ) {}

    public record UserSummary(
            Long id,
            String fullName,
            String email,
            Role role,
            String phone
    ) {}

    public record AuthResponse(
            String token,
            UserSummary user
    ) {}
}
