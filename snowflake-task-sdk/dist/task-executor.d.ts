import { AWSConfig, ExecutionResult, TaskConfig } from "./types";
export declare class TaskExecutor {
    private executor;
    private logger;
    private taskName;
    private config;
    constructor(taskName: string, taskConfig: TaskConfig, environment?: string, awsConfig?: AWSConfig);
    execute(taskDir?: string): Promise<ExecutionResult>;
    executeRollback(taskDir?: string): Promise<ExecutionResult>;
    verify(taskDir?: string): Promise<ExecutionResult>;
    private executeSqlObject;
    private loadSqlFile;
    private getMainProcedure;
    private logExecution;
    static fromTaskDirectory(taskDir: string, environment?: string, awsConfig?: AWSConfig): Promise<TaskExecutor>;
    static fromConfig(taskName: string, config: TaskConfig, environment?: string, awsConfig?: AWSConfig): Promise<TaskExecutor>;
}
//# sourceMappingURL=task-executor.d.ts.map