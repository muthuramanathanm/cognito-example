export interface SnowflakeConfig {
    user: string;
    password: string;
    account: string;
    role?: string;
    database?: string;
    schema?: string;
    warehouse?: string;
}
export interface AWSConfig {
    region?: string;
    useSSM?: boolean;
    ssmParameterPrefix?: string;
    useSecretsManager?: boolean;
    secretName?: string;
}
export interface TaskConfig {
    description: string;
    owner: string;
    contact: string;
    executable: boolean;
    schedule: string;
    execution_script?: string;
    environments: string[];
    dependencies: string[];
    snowflake: {
        database: string;
        schema: string;
        objects: SnowflakeObject[];
    };
    monitoring: {
        enabled: boolean;
        alerts: {
            on_failure: boolean;
            on_success: boolean;
        };
    };
    tags: string[];
    archive_after_success?: boolean;
}
export interface SnowflakeObject {
    type: "procedure" | "ddl" | "dml" | "mixed";
    name: string;
    sql_file: string;
}
export interface ValidationResult {
    valid: boolean;
    errors: string[];
    warnings: string[];
    taskName: string;
}
export interface ExecutionResult {
    success: boolean;
    duration: number;
    rowsAffected?: number;
    error?: string;
    logs: string[];
}
export interface TaskExecutionLog {
    taskName: string;
    executionStart: Date;
    executionEnd?: Date;
    status: "running" | "success" | "failed";
    message: string;
    rowsAffected?: number;
    environment: string;
}
//# sourceMappingURL=types.d.ts.map