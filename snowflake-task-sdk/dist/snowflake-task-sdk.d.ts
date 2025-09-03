import { AWSConfig, ExecutionResult, TaskConfig, ValidationResult } from "./types";
export declare class SnowflakeTaskSDK {
    private environment;
    private awsConfig?;
    private logger;
    constructor(environment?: string, awsConfig?: AWSConfig);
    /**
     * Execute a task from a directory containing task.json and sql files
     */
    executeTaskFromDirectory(taskDir: string): Promise<ExecutionResult>;
    /**
     * Execute a task from a configuration object and SQL content
     */
    executeTask(taskName: string, config: TaskConfig, sqlFiles: Map<string, string>): Promise<ExecutionResult>;
    /**
     * Execute rollback for a task
     */
    rollbackTask(taskDir: string): Promise<ExecutionResult>;
    /**
     * Verify a task deployment
     */
    verifyTask(taskDir: string): Promise<ExecutionResult>;
    /**
     * Validate a single task directory
     */
    validateTask(taskDir: string): Promise<ValidationResult>;
    /**
     * Validate all tasks in a directory
     */
    validateAllTasks(tasksDir: string): Promise<ValidationResult[]>;
    /**
     * Execute raw SQL with error handling
     */
    executeSql(sql: string, description?: string, ignoreErrors?: string[]): Promise<any>;
    /**
     * Test Snowflake connection
     */
    testConnection(): Promise<boolean>;
    /**
     * Get execution logs for a task
     */
    getTaskLogs(taskName: string, limit?: number): Promise<any[]>;
    /**
     * Create a simple task configuration
     */
    /**
     * Discover all task directories in a given directory
     * Now supports both task.json mode and simple SQL-only mode
     */
    discoverTasks(tasksDir: string): Promise<string[]>;
    static createTaskConfig(options: {
        description: string;
        owner: string;
        contact: string;
        database?: string;
        schema?: string;
        sqlFiles: {
            type: "ddl" | "dml" | "procedure" | "mixed";
            name: string;
            file: string;
        }[];
        executable?: boolean;
        environments?: string[];
        monitoring?: boolean;
    }): TaskConfig;
}
//# sourceMappingURL=snowflake-task-sdk.d.ts.map