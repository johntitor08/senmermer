/* =============================================================
   Sen Mermer Platform - SenMermerPlatformDB schema
   Idempotent: her obje IF NOT EXISTS kontrolleriyle oluşturulur.
   Bu script SenMermerPlatformDB veritabanı bağlamında çalıştırılır.
   ============================================================= */

/* ---------------- departments ---------------- */
IF OBJECT_ID(N'dbo.departments', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.departments (
    department_id        uniqueidentifier NOT NULL CONSTRAINT DF_departments_id DEFAULT NEWID(),
    name                 nvarchar(150)    NOT NULL,
    code                 nvarchar(60)     NOT NULL,
    parent_department_id uniqueidentifier NULL,
    is_active            bit              NOT NULL CONSTRAINT DF_departments_is_active DEFAULT 1,
    created_at           datetime2        NOT NULL CONSTRAINT DF_departments_created_at DEFAULT SYSUTCDATETIME(),
    updated_at           datetime2        NOT NULL CONSTRAINT DF_departments_updated_at DEFAULT SYSUTCDATETIME(),
    CONSTRAINT PK_departments PRIMARY KEY (department_id),
    CONSTRAINT UQ_departments_code UNIQUE (code),
    CONSTRAINT FK_departments_parent FOREIGN KEY (parent_department_id) REFERENCES dbo.departments (department_id),
    CONSTRAINT CK_departments_not_own_parent CHECK (parent_department_id IS NULL OR parent_department_id <> department_id)
  );
END
GO

/* ---------------- users ---------------- */
IF OBJECT_ID(N'dbo.users', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.users (
    user_id               uniqueidentifier NOT NULL CONSTRAINT DF_users_id DEFAULT NEWID(),
    department_id         uniqueidentifier NULL,
    email                 nvarchar(255)    NULL,
    username              nvarchar(60)     NOT NULL,
    display_name          nvarchar(150)    NOT NULL,
    password_hash         nvarchar(255)    NOT NULL,
    status                nvarchar(20)     NOT NULL CONSTRAINT DF_users_status DEFAULT N'active',
    failed_login_attempts int              NOT NULL CONSTRAINT DF_users_failed_attempts DEFAULT 0,
    locked_until_at       datetime2        NULL,
    password_changed_at   datetime2        NULL,
    last_login_at         datetime2        NULL,
    last_application_id   uniqueidentifier NULL,
    updated_by_user_id    uniqueidentifier NULL,
    created_at            datetime2        NOT NULL CONSTRAINT DF_users_created_at DEFAULT SYSUTCDATETIME(),
    updated_at            datetime2        NOT NULL CONSTRAINT DF_users_updated_at DEFAULT SYSUTCDATETIME(),
    CONSTRAINT PK_users PRIMARY KEY (user_id),
    CONSTRAINT FK_users_department FOREIGN KEY (department_id) REFERENCES dbo.departments (department_id),
    CONSTRAINT FK_users_updated_by FOREIGN KEY (updated_by_user_id) REFERENCES dbo.users (user_id),
    CONSTRAINT CK_users_status CHECK (status IN (N'active', N'inactive', N'locked'))
  );
END
GO

/* username unique - case insensitive (varsayılan CI collation ile) */
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UQ_users_username' AND object_id = OBJECT_ID(N'dbo.users'))
BEGIN
  CREATE UNIQUE INDEX UQ_users_username ON dbo.users (username);
END
GO

/* email unique - yalnız null olmayanlar için filtered unique index */
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UQ_users_email' AND object_id = OBJECT_ID(N'dbo.users'))
BEGIN
  CREATE UNIQUE INDEX UQ_users_email ON dbo.users (email) WHERE email IS NOT NULL;
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_users_department' AND object_id = OBJECT_ID(N'dbo.users'))
BEGIN
  CREATE INDEX IX_users_department ON dbo.users (department_id);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_users_status' AND object_id = OBJECT_ID(N'dbo.users'))
BEGIN
  CREATE INDEX IX_users_status ON dbo.users (status);
END
GO

/* ---------------- applications ---------------- */
IF OBJECT_ID(N'dbo.applications', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.applications (
    application_id uniqueidentifier NOT NULL CONSTRAINT DF_applications_id DEFAULT NEWID(),
    app_key        nvarchar(100)    NOT NULL,
    name           nvarchar(150)    NOT NULL,
    description    nvarchar(1000)   NULL,
    icon_url       nvarchar(1000)   NULL,
    launch_url     nvarchar(1000)   NOT NULL,
    is_active      bit              NOT NULL CONSTRAINT DF_applications_is_active DEFAULT 1,
    created_by     uniqueidentifier NULL,
    updated_by     uniqueidentifier NULL,
    created_at     datetime2        NOT NULL CONSTRAINT DF_applications_created_at DEFAULT SYSUTCDATETIME(),
    updated_at     datetime2        NOT NULL CONSTRAINT DF_applications_updated_at DEFAULT SYSUTCDATETIME(),
    CONSTRAINT PK_applications PRIMARY KEY (application_id),
    CONSTRAINT UQ_applications_app_key UNIQUE (app_key),
    CONSTRAINT FK_applications_created_by FOREIGN KEY (created_by) REFERENCES dbo.users (user_id),
    CONSTRAINT FK_applications_updated_by FOREIGN KEY (updated_by) REFERENCES dbo.users (user_id)
  );
END
GO

/* users.last_application_id FK (applications tablosundan sonra eklenir) */
IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = N'FK_users_last_application')
BEGIN
  ALTER TABLE dbo.users
    ADD CONSTRAINT FK_users_last_application FOREIGN KEY (last_application_id) REFERENCES dbo.applications (application_id);
END
GO

/* ---------------- roles ---------------- */
IF OBJECT_ID(N'dbo.roles', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.roles (
    role_id        uniqueidentifier NOT NULL CONSTRAINT DF_roles_id DEFAULT NEWID(),
    application_id uniqueidentifier NULL,
    name           nvarchar(150)    NOT NULL,
    code           nvarchar(100)    NOT NULL,
    description    nvarchar(1000)   NULL,
    is_system      bit              NOT NULL CONSTRAINT DF_roles_is_system DEFAULT 0,
    is_active      bit              NOT NULL CONSTRAINT DF_roles_is_active DEFAULT 1,
    created_at     datetime2        NOT NULL CONSTRAINT DF_roles_created_at DEFAULT SYSUTCDATETIME(),
    updated_at     datetime2        NOT NULL CONSTRAINT DF_roles_updated_at DEFAULT SYSUTCDATETIME(),
    CONSTRAINT PK_roles PRIMARY KEY (role_id),
    CONSTRAINT UQ_roles_code UNIQUE (code),
    CONSTRAINT FK_roles_application FOREIGN KEY (application_id) REFERENCES dbo.applications (application_id)
  );
END
GO

/* ---------------- permissions ---------------- */
IF OBJECT_ID(N'dbo.permissions', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.permissions (
    permission_id  uniqueidentifier NOT NULL CONSTRAINT DF_permissions_id DEFAULT NEWID(),
    application_id uniqueidentifier NULL,
    code           nvarchar(150)    NOT NULL,
    resource       nvarchar(100)    NOT NULL,
    action         nvarchar(100)    NOT NULL,
    description    nvarchar(1000)   NULL,
    created_at     datetime2        NOT NULL CONSTRAINT DF_permissions_created_at DEFAULT SYSUTCDATETIME(),
    CONSTRAINT PK_permissions PRIMARY KEY (permission_id),
    CONSTRAINT UQ_permissions_code UNIQUE (code),
    CONSTRAINT FK_permissions_application FOREIGN KEY (application_id) REFERENCES dbo.applications (application_id)
  );
END
GO

/* ---------------- role_permissions ---------------- */
IF OBJECT_ID(N'dbo.role_permissions', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.role_permissions (
    role_id       uniqueidentifier NOT NULL,
    permission_id uniqueidentifier NOT NULL,
    created_at    datetime2        NOT NULL CONSTRAINT DF_role_permissions_created_at DEFAULT SYSUTCDATETIME(),
    CONSTRAINT PK_role_permissions PRIMARY KEY (role_id, permission_id),
    CONSTRAINT FK_role_permissions_role FOREIGN KEY (role_id) REFERENCES dbo.roles (role_id) ON DELETE CASCADE,
    CONSTRAINT FK_role_permissions_permission FOREIGN KEY (permission_id) REFERENCES dbo.permissions (permission_id) ON DELETE CASCADE
  );
END
GO

/* ---------------- user_roles ---------------- */
IF OBJECT_ID(N'dbo.user_roles', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.user_roles (
    user_id     uniqueidentifier NOT NULL,
    role_id     uniqueidentifier NOT NULL,
    assigned_by uniqueidentifier NULL,
    assigned_at datetime2        NOT NULL CONSTRAINT DF_user_roles_assigned_at DEFAULT SYSUTCDATETIME(),
    CONSTRAINT PK_user_roles PRIMARY KEY (user_id, role_id),
    CONSTRAINT FK_user_roles_user FOREIGN KEY (user_id) REFERENCES dbo.users (user_id) ON DELETE CASCADE,
    CONSTRAINT FK_user_roles_role FOREIGN KEY (role_id) REFERENCES dbo.roles (role_id) ON DELETE CASCADE,
    CONSTRAINT FK_user_roles_assigned_by FOREIGN KEY (assigned_by) REFERENCES dbo.users (user_id)
  );
END
GO

/* ---------------- application_role_access ---------------- */
IF OBJECT_ID(N'dbo.application_role_access', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.application_role_access (
    application_id uniqueidentifier NOT NULL,
    role_id        uniqueidentifier NOT NULL,
    created_by     uniqueidentifier NULL,
    created_at     datetime2        NOT NULL CONSTRAINT DF_app_role_access_created_at DEFAULT SYSUTCDATETIME(),
    CONSTRAINT PK_application_role_access PRIMARY KEY (application_id, role_id),
    CONSTRAINT FK_app_role_access_application FOREIGN KEY (application_id) REFERENCES dbo.applications (application_id) ON DELETE CASCADE,
    CONSTRAINT FK_app_role_access_role FOREIGN KEY (role_id) REFERENCES dbo.roles (role_id) ON DELETE CASCADE,
    CONSTRAINT FK_app_role_access_created_by FOREIGN KEY (created_by) REFERENCES dbo.users (user_id)
  );
END
GO

/* ---------------- application_user_access ---------------- */
IF OBJECT_ID(N'dbo.application_user_access', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.application_user_access (
    application_id uniqueidentifier NOT NULL,
    user_id        uniqueidentifier NOT NULL,
    created_by     uniqueidentifier NULL,
    created_at     datetime2        NOT NULL CONSTRAINT DF_app_user_access_created_at DEFAULT SYSUTCDATETIME(),
    CONSTRAINT PK_application_user_access PRIMARY KEY (application_id, user_id),
    CONSTRAINT FK_app_user_access_application FOREIGN KEY (application_id) REFERENCES dbo.applications (application_id) ON DELETE CASCADE,
    CONSTRAINT FK_app_user_access_user FOREIGN KEY (user_id) REFERENCES dbo.users (user_id) ON DELETE CASCADE,
    CONSTRAINT FK_app_user_access_created_by FOREIGN KEY (created_by) REFERENCES dbo.users (user_id)
  );
END
GO

/* ---------------- application_permission_grants ---------------- */
IF OBJECT_ID(N'dbo.application_permission_grants', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.application_permission_grants (
    application_permission_grant_id uniqueidentifier NOT NULL CONSTRAINT DF_app_perm_grants_id DEFAULT NEWID(),
    application_id   uniqueidentifier NOT NULL,
    permission_scope nvarchar(20)     NOT NULL,
    role_id          uniqueidentifier NULL,
    user_id          uniqueidentifier NULL,
    created_by       uniqueidentifier NULL,
    created_at       datetime2        NOT NULL CONSTRAINT DF_app_perm_grants_created_at DEFAULT SYSUTCDATETIME(),
    CONSTRAINT PK_application_permission_grants PRIMARY KEY (application_permission_grant_id),
    CONSTRAINT FK_app_perm_grants_application FOREIGN KEY (application_id) REFERENCES dbo.applications (application_id) ON DELETE CASCADE,
    CONSTRAINT FK_app_perm_grants_role FOREIGN KEY (role_id) REFERENCES dbo.roles (role_id),
    CONSTRAINT FK_app_perm_grants_user FOREIGN KEY (user_id) REFERENCES dbo.users (user_id),
    CONSTRAINT FK_app_perm_grants_created_by FOREIGN KEY (created_by) REFERENCES dbo.users (user_id),
    CONSTRAINT CK_app_perm_grants_scope CHECK (permission_scope IN (N'view', N'edit', N'delete', N'admin')),
    CONSTRAINT CK_app_perm_grants_target CHECK (
      (role_id IS NOT NULL AND user_id IS NULL) OR (role_id IS NULL AND user_id IS NOT NULL)
    )
  );
END
GO

/* duplicate grant engelleme - role grantleri */
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UQ_app_perm_grants_role' AND object_id = OBJECT_ID(N'dbo.application_permission_grants'))
BEGIN
  CREATE UNIQUE INDEX UQ_app_perm_grants_role
    ON dbo.application_permission_grants (application_id, permission_scope, role_id)
    WHERE role_id IS NOT NULL;
END
GO

/* duplicate grant engelleme - user grantleri */
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UQ_app_perm_grants_user' AND object_id = OBJECT_ID(N'dbo.application_permission_grants'))
BEGIN
  CREATE UNIQUE INDEX UQ_app_perm_grants_user
    ON dbo.application_permission_grants (application_id, permission_scope, user_id)
    WHERE user_id IS NOT NULL;
END
GO

/* ---------------- user_application_overrides ---------------- */
IF OBJECT_ID(N'dbo.user_application_overrides', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.user_application_overrides (
    user_id        uniqueidentifier NOT NULL,
    application_id uniqueidentifier NOT NULL,
    access_type    nvarchar(20)     NOT NULL,
    reason         nvarchar(1000)   NULL,
    created_by     uniqueidentifier NULL,
    created_at     datetime2        NOT NULL CONSTRAINT DF_user_app_overrides_created_at DEFAULT SYSUTCDATETIME(),
    CONSTRAINT PK_user_application_overrides PRIMARY KEY (user_id, application_id),
    CONSTRAINT FK_user_app_overrides_user FOREIGN KEY (user_id) REFERENCES dbo.users (user_id) ON DELETE CASCADE,
    CONSTRAINT FK_user_app_overrides_application FOREIGN KEY (application_id) REFERENCES dbo.applications (application_id) ON DELETE CASCADE,
    CONSTRAINT FK_user_app_overrides_created_by FOREIGN KEY (created_by) REFERENCES dbo.users (user_id),
    CONSTRAINT CK_user_app_overrides_type CHECK (access_type IN (N'allow', N'deny'))
  );
END
GO

/* ---------------- user_sessions ---------------- */
IF OBJECT_ID(N'dbo.user_sessions', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.user_sessions (
    session_id    uniqueidentifier NOT NULL CONSTRAINT DF_user_sessions_id DEFAULT NEWID(),
    user_id       uniqueidentifier NOT NULL,
    device_id     nvarchar(255)    NULL,
    ip_address    nvarchar(100)    NULL,
    user_agent    nvarchar(1000)   NULL,
    created_at    datetime2        NOT NULL CONSTRAINT DF_user_sessions_created_at DEFAULT SYSUTCDATETIME(),
    last_seen_at  datetime2        NOT NULL CONSTRAINT DF_user_sessions_last_seen_at DEFAULT SYSUTCDATETIME(),
    expires_at    datetime2        NOT NULL,
    revoked_at    datetime2        NULL,
    revoke_reason nvarchar(500)    NULL,
    CONSTRAINT PK_user_sessions PRIMARY KEY (session_id),
    CONSTRAINT FK_user_sessions_user FOREIGN KEY (user_id) REFERENCES dbo.users (user_id) ON DELETE CASCADE
  );
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_user_sessions_user' AND object_id = OBJECT_ID(N'dbo.user_sessions'))
BEGIN
  CREATE INDEX IX_user_sessions_user ON dbo.user_sessions (user_id, revoked_at, expires_at);
END
GO

/* ---------------- refresh_tokens ---------------- */
IF OBJECT_ID(N'dbo.refresh_tokens', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.refresh_tokens (
    refresh_token_id     uniqueidentifier NOT NULL CONSTRAINT DF_refresh_tokens_id DEFAULT NEWID(),
    session_id           uniqueidentifier NOT NULL,
    token_hash           nvarchar(255)    NOT NULL,
    family_id            uniqueidentifier NOT NULL,
    replaced_by_token_id uniqueidentifier NULL,
    created_at           datetime2        NOT NULL CONSTRAINT DF_refresh_tokens_created_at DEFAULT SYSUTCDATETIME(),
    expires_at           datetime2        NOT NULL,
    revoked_at           datetime2        NULL,
    CONSTRAINT PK_refresh_tokens PRIMARY KEY (refresh_token_id),
    CONSTRAINT FK_refresh_tokens_session FOREIGN KEY (session_id) REFERENCES dbo.user_sessions (session_id) ON DELETE CASCADE,
    CONSTRAINT FK_refresh_tokens_replaced_by FOREIGN KEY (replaced_by_token_id) REFERENCES dbo.refresh_tokens (refresh_token_id)
  );
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_refresh_tokens_hash' AND object_id = OBJECT_ID(N'dbo.refresh_tokens'))
BEGIN
  CREATE UNIQUE INDEX IX_refresh_tokens_hash ON dbo.refresh_tokens (token_hash);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_refresh_tokens_family' AND object_id = OBJECT_ID(N'dbo.refresh_tokens'))
BEGIN
  CREATE INDEX IX_refresh_tokens_family ON dbo.refresh_tokens (family_id);
END
GO

/* ---------------- password_reset_tokens ---------------- */
IF OBJECT_ID(N'dbo.password_reset_tokens', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.password_reset_tokens (
    password_reset_token_id uniqueidentifier NOT NULL CONSTRAINT DF_pwd_reset_tokens_id DEFAULT NEWID(),
    user_id    uniqueidentifier NOT NULL,
    token_hash nvarchar(255)    NOT NULL,
    created_at datetime2        NOT NULL CONSTRAINT DF_pwd_reset_tokens_created_at DEFAULT SYSUTCDATETIME(),
    expires_at datetime2        NOT NULL,
    used_at    datetime2        NULL,
    CONSTRAINT PK_password_reset_tokens PRIMARY KEY (password_reset_token_id),
    CONSTRAINT FK_pwd_reset_tokens_user FOREIGN KEY (user_id) REFERENCES dbo.users (user_id) ON DELETE CASCADE
  );
END
GO

/* ---------------- audit_logs ---------------- */
IF OBJECT_ID(N'dbo.audit_logs', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.audit_logs (
    audit_log_id   uniqueidentifier NOT NULL CONSTRAINT DF_audit_logs_id DEFAULT NEWID(),
    actor_user_id  uniqueidentifier NULL,
    action         nvarchar(150)    NOT NULL,
    entity_type    nvarchar(100)    NOT NULL,
    entity_id      nvarchar(150)    NULL,
    outcome        nvarchar(30)     NOT NULL,
    ip_address     nvarchar(100)    NULL,
    user_agent     nvarchar(1000)   NULL,
    correlation_id nvarchar(150)    NULL,
    details_json   nvarchar(max)    NULL,
    created_at     datetime2        NOT NULL CONSTRAINT DF_audit_logs_created_at DEFAULT SYSUTCDATETIME(),
    CONSTRAINT PK_audit_logs PRIMARY KEY (audit_log_id),
    CONSTRAINT FK_audit_logs_actor FOREIGN KEY (actor_user_id) REFERENCES dbo.users (user_id),
    CONSTRAINT CK_audit_logs_details_json CHECK (details_json IS NULL OR ISJSON(details_json) = 1)
  );
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_audit_logs_created' AND object_id = OBJECT_ID(N'dbo.audit_logs'))
BEGIN
  CREATE INDEX IX_audit_logs_created ON dbo.audit_logs (created_at DESC);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_audit_logs_actor' AND object_id = OBJECT_ID(N'dbo.audit_logs'))
BEGIN
  CREATE INDEX IX_audit_logs_actor ON dbo.audit_logs (actor_user_id);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_audit_logs_entity' AND object_id = OBJECT_ID(N'dbo.audit_logs'))
BEGIN
  CREATE INDEX IX_audit_logs_entity ON dbo.audit_logs (entity_type, entity_id);
END
GO

/* ---------------- notifications ---------------- */
IF OBJECT_ID(N'dbo.notifications', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.notifications (
    notification_id     uniqueidentifier NOT NULL CONSTRAINT DF_notifications_id DEFAULT NEWID(),
    recipient_user_id   uniqueidentifier NULL,
    title               nvarchar(250)    NOT NULL,
    body                nvarchar(2000)   NOT NULL,
    category            nvarchar(30)     NOT NULL,
    severity            nvarchar(30)     NOT NULL,
    related_entity_type nvarchar(100)    NULL,
    related_entity_id   nvarchar(150)    NULL,
    is_read             bit              NOT NULL CONSTRAINT DF_notifications_is_read DEFAULT 0,
    read_at             datetime2        NULL,
    created_at          datetime2        NOT NULL CONSTRAINT DF_notifications_created_at DEFAULT SYSUTCDATETIME(),
    CONSTRAINT PK_notifications PRIMARY KEY (notification_id),
    CONSTRAINT FK_notifications_recipient FOREIGN KEY (recipient_user_id) REFERENCES dbo.users (user_id),
    CONSTRAINT CK_notifications_category CHECK (category IN (N'security', N'authorization', N'account', N'system')),
    CONSTRAINT CK_notifications_severity CHECK (severity IN (N'info', N'warning', N'critical'))
  );
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_notifications_recipient' AND object_id = OBJECT_ID(N'dbo.notifications'))
BEGIN
  CREATE INDEX IX_notifications_recipient ON dbo.notifications (recipient_user_id, created_at DESC);
END
GO

/* ---------------- notification_role_targets ---------------- */
IF OBJECT_ID(N'dbo.notification_role_targets', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.notification_role_targets (
    notification_id uniqueidentifier NOT NULL,
    role_id         uniqueidentifier NOT NULL,
    created_at      datetime2        NOT NULL CONSTRAINT DF_notif_role_targets_created_at DEFAULT SYSUTCDATETIME(),
    CONSTRAINT PK_notification_role_targets PRIMARY KEY (notification_id, role_id),
    CONSTRAINT FK_notif_role_targets_notification FOREIGN KEY (notification_id) REFERENCES dbo.notifications (notification_id) ON DELETE CASCADE,
    CONSTRAINT FK_notif_role_targets_role FOREIGN KEY (role_id) REFERENCES dbo.roles (role_id) ON DELETE CASCADE
  );
END
GO

/* ---------------- notification_user_reads ---------------- */
IF OBJECT_ID(N'dbo.notification_user_reads', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.notification_user_reads (
    notification_id uniqueidentifier NOT NULL,
    user_id         uniqueidentifier NOT NULL,
    is_read         bit              NOT NULL,
    read_at         datetime2        NULL,
    updated_at      datetime2        NOT NULL CONSTRAINT DF_notif_user_reads_updated_at DEFAULT SYSUTCDATETIME(),
    CONSTRAINT PK_notification_user_reads PRIMARY KEY (notification_id, user_id),
    CONSTRAINT FK_notif_user_reads_notification FOREIGN KEY (notification_id) REFERENCES dbo.notifications (notification_id) ON DELETE CASCADE,
    CONSTRAINT FK_notif_user_reads_user FOREIGN KEY (user_id) REFERENCES dbo.users (user_id) ON DELETE CASCADE
  );
END
GO

/* ---------------- login_history ---------------- */
IF OBJECT_ID(N'dbo.login_history', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.login_history (
    login_history_id uniqueidentifier NOT NULL CONSTRAINT DF_login_history_id DEFAULT NEWID(),
    user_id          uniqueidentifier NULL,
    username         nvarchar(60)     NOT NULL,
    outcome          nvarchar(30)     NOT NULL,
    failure_reason   nvarchar(250)    NULL,
    ip_address       nvarchar(100)    NULL,
    user_agent       nvarchar(1000)   NULL,
    created_at       datetime2        NOT NULL CONSTRAINT DF_login_history_created_at DEFAULT SYSUTCDATETIME(),
    CONSTRAINT PK_login_history PRIMARY KEY (login_history_id),
    CONSTRAINT FK_login_history_user FOREIGN KEY (user_id) REFERENCES dbo.users (user_id)
  );
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_login_history_user' AND object_id = OBJECT_ID(N'dbo.login_history'))
BEGIN
  CREATE INDEX IX_login_history_user ON dbo.login_history (user_id, created_at DESC);
END
GO
