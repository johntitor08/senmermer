export interface CurrentUser {
  userId: string;
  sessionId: string;
  username: string;
  email: string | null;
  displayName: string;
  status: string;
  departmentId: string | null;
  roles: string[];
  permissions: string[];
}

export interface DbUserRow {
  user_id: string;
  department_id: string | null;
  email: string | null;
  username: string;
  display_name: string;
  password_hash: string;
  status: string;
  failed_login_attempts: number;
  locked_until_at: Date | null;
  password_changed_at: Date | null;
  last_login_at: Date | null;
  last_application_id: string | null;
  created_at: Date;
  updated_at: Date;
}

export interface DbSessionRow {
  session_id: string;
  user_id: string;
  device_id: string | null;
  ip_address: string | null;
  user_agent: string | null;
  created_at: Date;
  last_seen_at: Date;
  expires_at: Date;
  revoked_at: Date | null;
  revoke_reason: string | null;
}

export interface DbRefreshTokenRow {
  refresh_token_id: string;
  session_id: string;
  token_hash: string;
  family_id: string;
  replaced_by_token_id: string | null;
  created_at: Date;
  expires_at: Date;
  revoked_at: Date | null;
}

export interface LoginResult {
  user: MeResponse;
  accessToken: string;
  refreshToken: string;
  accessTokenExpiresInSeconds: number;
}

export interface MeResponse {
  id: string;
  username: string;
  email: string | null;
  displayName: string;
  status: string;
  department: { id: string; code: string; name: string } | null;
  roles: string[];
  permissions: string[];
}

export interface RequestContextInfo {
  ipAddress: string | null;
  userAgent: string | null;
  correlationId: string | null;
  deviceId: string | null;
}
