package com.trinetra.auth.dto;

import com.trinetra.auth.entity.Role;
import lombok.Builder;
import lombok.Data;

import java.util.UUID;

@Data
@Builder
public class AuthResponse {
    private String token;
    private String tokenType;
    private UUID userId;
    private String username;
    private Role role;
    private long expiresIn;
}
