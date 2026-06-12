export interface AuthUser {
  id: string;
  username: string;
  email: string | null;
  displayName: string;
  status: string;
  department: { id: string; code: string; name: string } | null;
  roles: string[];
  permissions: string[];
}

export interface LoginResponse {
  user: AuthUser;
  accessToken: string;
  refreshToken: string;
  accessTokenExpiresInSeconds: number;
}
