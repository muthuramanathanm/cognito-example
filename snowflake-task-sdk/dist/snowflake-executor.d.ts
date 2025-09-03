import { AWSConfig, TaskExecutionLog } from "./types";
export declare class SnowflakeExecutor {
    private connection;
    private credentials;
    private logger;
    private environment;
    constructor(environment?: string, awsConfig?: AWSConfig);
    private loadCredentials;
    private loadCredentialsFromAWS;
    private loadCredentialsFromEnv;
    connect(): Promise<boolean>;
    executeSql(sql: string, description?: string, ignoreErrors?: string[]): Promise<any>;
    executeProcedure(procedureName: string): Promise<any>;
    executeStatements(sqlContent: string): Promise<void>;
    logTaskExecution(log: TaskExecutionLog): Promise<void>;
    getTaskLogs(taskName: string, limit?: number): Promise<any[]>;
    close(): Promise<void>;
}
//# sourceMappingURL=snowflake-executor.d.ts.map